/**
 * Where the rules engine runs : a server ( zvtes-server on engine.krcg.org, docs/protocol.md of
 * zero-vtes ) ; a game created over HTTP, played over a WebSocket ( ./link.ts ). The server's
 * messages ( ../api.ts, generated from its schema ) are translated into EngineOut steps for the
 * driver ( ./stepper.ts ) : one message per decision taken, the table after it, the user's
 * decisions, the end. Copies stand for the engine's ids : a minion is its card's copy, a card in
 * play its copy.
 */

import type {
    ClaimResponse,
    CreatedGame,
    GameSpec,
    Joined,
    Out,
    SpecError,
    TableView,
} from '@/client/engine/api.ts'
import type { EngineLayout, EngineOut } from '@/client/engine/types.ts'
import { type EnginePrompting, promptingOf, promptingPatch } from '@/client/engine/prompting.ts'
import {
    EngineGone,
    EngineRefused,
    EngineTaken,
    EngineUnreachable,
} from '@/client/engine/host/errors.ts'
import { EngineLink, gameGone, openSocket, type LinkOptions } from '@/client/engine/host/link.ts'
import {
    claimSeat,
    forgetSeat,
    releaseSeat,
    saveSeatLayout,
    type Seat,
} from '@/client/engine/host/seat.ts'
import { ENGINE_SERVER } from '@/client/engine/host/server.ts'
import { Stepper } from '@/client/engine/host/stepper.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'

export class EngineHost {
    private queue: EngineOut[] = []
    private waiting: VoidFunction[] = []
    private stepper = new Stepper()
    private link: EngineLink
    private lastDecision = -1
    private answered = true
    private failure: Error | null = null
    // The server paused the game ( its idle time passed ) : the seat resumes it, so it is kept
    private paused = false
    // Told when the connection drops ( true ) and when the game is joined again ( false )
    onConnection?: (lost: boolean) => void
    // Told when a decision comes in, with whether it can be undone
    onDecision?: (undo: boolean) => void
    // The seat taken : its game's seats, and the table as it stands
    private joined: Joined | null = null
    // The replay under way, up to the message numbered replayTo : its decisions were answered already
    private replaying = false
    private replayTo = 0
    // The decision the last undo went back to
    private undoneTo: number | undefined

    private constructor(
        private game: string,
        token: string,
        ws: WebSocket,
        options?: LinkOptions,
    ) {
        this.link = new EngineLink(
            game,
            token,
            ws,
            {
                message: m => this.receive(m),
                failed: error => {
                    if (error instanceof EngineGone) {
                        forgetSeat(game)
                    }
                    this.fail(error)
                },
                connection: lost => this.onConnection?.(lost),
            },
            options,
        )
    }

    // A game created on the server, the user's seat joined ( the table as it was dealt )
    static async create(spec: GameSpec): Promise<EngineHost> {
        const res = await fetch(`${ENGINE_SERVER}/games`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(spec),
        })
        if (!res.ok) {
            const text = await res.text()
            let refusal: SpecError | null = null
            try {
                refusal = JSON.parse(text) as SpecError
            } catch {
                // Not a spec refused : the server is full, too many games this hour
            }
            throw new EngineRefused(refusal, text)
        }
        const created: CreatedGame = await res.json()
        const seatClaim = created.seats[0]
        if (!seatClaim) {
            throw new I18NMessageError(
                msg('engine.errors.noSeat'),
                'The engine server returned no seat claim',
            )
        }
        const claimRes = await fetch(`${ENGINE_SERVER}/games/${created.game}/claim`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ claim: seatClaim.claim }),
        })
        if (!claimRes.ok) {
            throw new I18NMessageError(
                msg('engine.errors.claimRefused', { status: claimRes.status }),
                `The engine server refused the seat claim : ${claimRes.status}`,
            )
        }
        const { token }: ClaimResponse = await claimRes.json()
        const ws = await openSocket(created.game)
        const host = new EngineHost(created.game, token, ws)
        claimSeat({ game: created.game, token })
        try {
            await host.seated()
            return host
        } catch (failure) {
            forgetSeat(created.game)
            throw failure
        }
    }

    // Where the cards in play are and how the hand is ordered, kept for a refresh ( see Seat )
    rememberLayout(layout: EngineLayout) {
        saveSeatLayout(this.game, layout)
    }

    // The game kept joined again ( the page refreshed, the browser reopened ) : the pending decision next, after the game
    // told again from its start when `replay` asks it ( see LinkOptions.fromStart ), else from the
    // table as it stands ; forgotten unless the server was out of reach ( a later refresh tries
    // again )
    static async resume(seat: Seat, replay = false): Promise<{ host: EngineHost; joined: Joined }> {
        let ws: WebSocket
        try {
            ws = await openSocket(seat.game)
        } catch (e) {
            if (await gameGone(seat.game)) {
                forgetSeat(seat.game)
                throw new EngineGone()
            }
            throw e
        }
        const host = new EngineHost(seat.game, seat.token, ws, {
            resuming: true,
            fromStart: replay,
        })
        try {
            const joined = await host.seated()
            // Taken over from the tab that had it, which no longer writes it
            claimSeat(seat)
            return { host, joined }
        } catch (failure) {
            if (!(failure instanceof EngineUnreachable) && !(failure instanceof EngineTaken)) {
                forgetSeat(seat.game)
            }
            throw failure
        }
    }

    // The table the game was joined at, once it is
    get joinedView(): TableView | undefined {
        return this.joined?.view
    }

    // How the server prompts the seat, as the game was joined
    get joinedPrompting(): EnginePrompting {
        return promptingOf(this.joined?.settings)
    }

    // The seat taken : the table as it stands. The game's steps follow it, queued for the driver.
    // The connection is closed when the seat could not be taken
    private async seated(): Promise<Joined> {
        while (!this.joined) {
            if (this.failure) {
                this.link.close()
                throw this.failure
            }
            await new Promise<void>(resolve => this.waiting.push(resolve))
        }
        return this.joined
    }

    // The game of a seat kept, given up without playing it : joined to leave it. A game that is gone,
    // played in another tab or out of reach is only forgotten here ( the server's timeout ends it )
    static async abandon(seat: Seat): Promise<void> {
        try {
            const { host } = await EngineHost.resume(seat)
            host.close()
        } catch {
            forgetSeat(seat.game)
        }
    }

    // The game left ( another started, the table reset ) : ended on the server, its connection
    // closed, never joined again
    close() {
        this.link.leave()
        if (!this.paused) {
            releaseSeat(this.game)
        }
    }

    private fail(error: Error) {
        this.failure ??= error
        this.link.stop()
        this.wake()
    }

    private wake() {
        const waiting = this.waiting
        this.waiting = []
        waiting.forEach(w => w())
    }

    private push(out: EngineOut) {
        if (this.replaying && out.type != 'decision') {
            out.replayed = true
        }
        this.queue.push(out)
        if (out.type == 'decision') {
            this.onDecision?.(out.undo)
        }
        this.wake()
    }

    // Whether the last decision told, not taken yet, can be undone
    queuedUndo(): boolean {
        const decision = this.queue.findLast(o => o.type == 'decision')
        return decision?.type == 'decision' && decision.undo
    }

    private async next(): Promise<EngineOut> {
        for (;;) {
            const out = this.queue.shift()
            if (out) {
                if (out.type == 'decision') {
                    this.answered = false
                }
                return out
            }
            if (this.failure) {
                throw this.failure
            }
            await new Promise<void>(resolve => this.waiting.push(resolve))
        }
    }

    private send(command: object) {
        this.answered = true
        this.link.send(command)
    }

    private receive(m: Out) {
        switch (m.type) {
            case 'replay':
                this.replaying = true
                this.replayTo = m.through
                break
            case 'joined':
                // No `replay` before it : the server holds none, the game goes on from the table as it
                // stands
                this.stepper.join(m.view)
                // The first one is kept : the table the steps to come follow from
                this.joined ??= m
                this.wake()
                break
            case 'events': {
                const stepped = this.stepper.events(m.events, m.view)
                if (!stepped) {
                    this.fail(new Error('Steps told before the table was joined'))
                    break
                }
                if (stepped.reset) {
                    this.queue = []
                    this.undoneTo = stepped.undoneTo
                }
                for (const step of stepped.steps) {
                    if (step.type == 'decided' && step.decision == this.lastDecision) {
                        this.answered = true
                    }
                    this.push(step)
                }
                break
            }
            case 'decision': {
                this.stepper.table(m.view)
                // Answered before the page refresh : the table as it found it, its answer the decision
                // taken next
                if (this.replaying) {
                    this.push(this.stepper.ran(m.view))
                    break
                }
                // Sent again when the game is joined again : keep the pending decision
                if (m.decision == this.lastDecision && (!this.answered || this.link.resent)) {
                    break
                }
                this.queue = this.queue.filter(
                    o => o.type != 'decision' || o.decision != m.decision,
                )
                this.lastDecision = m.decision
                this.push({ ...m, ...this.stepper.take() })
                break
            }
            case 'over':
                this.link.close()
                this.paused = m.reason.type == 'idle_timeout'
                if (!this.paused) {
                    forgetSeat(this.game)
                }
                this.stepper.table(m.view)
                this.push({
                    type: 'over',
                    reason: m.reason,
                    vps: m.vp_halves.map(v => v / 2),
                    ...this.stepper.take(),
                    view: m.view,
                })
                break
            case 'error':
                // The seat joined from another tab : the server closes this connection next
                if (m.error == 'seat_taken') {
                    this.fail(new EngineTaken())
                    break
                }
                // Joined again as the game ended
                if (!this.joined && m.error == 'over') {
                    this.fail(new EngineGone())
                    break
                }
                this.fail(
                    new I18NMessageError(
                        msg('engine.errors.serverRefused', { error: m.error }),
                        `The engine server refused : ${m.error}`,
                    ),
                )
                break
        }
        // The last message told again : what follows is the game's own
        if (this.replaying && m.seq >= this.replayTo) {
            this.replaying = false
            this.wake()
        }
    }

    // The batch a command is answered with : the decision or the end it ends on
    private async settled(): Promise<void> {
        while (!this.queue.some(o => o.type == 'decision' || o.type == 'over')) {
            if (this.failure) {
                throw this.failure
            }
            await new Promise<void>(resolve => this.waiting.push(resolve))
        }
    }

    // The steps a resume replays ( see LinkOptions.fromStart ), once all of them are told : taken out
    // of the queue, the pending decision left in it. None when no replay was asked or the server had
    // none
    async replayed(): Promise<EngineOut[]> {
        while (this.link.replayAsked || this.replaying) {
            if (this.failure) {
                throw this.failure
            }
            await new Promise<void>(resolve => this.waiting.push(resolve))
        }
        const replayed: EngineOut[] = []
        for (
            let head = this.queue[0];
            head?.type != 'decision' && head?.replayed;
            head = this.queue[0]
        ) {
            replayed.push(head)
            this.queue.shift()
        }
        return replayed
    }

    // The next message : a decision for the human, a decision taken by a bot, or the end of the game
    async advance(): Promise<EngineOut> {
        return this.next()
    }

    async answer(decision: number, index: number, card?: number): Promise<EngineOut> {
        if (decision == this.lastDecision) {
            // Already answered : the step it started is on its way
            if (!this.answered) {
                this.send({ type: 'answer', decision, option: index, card })
            }
        } else if (!this.queue.length) {
            // An answer to a decision that is no longer the pending one, with nothing told since :
            // nothing would ever come
            throw new Error(`Decision ${decision} answered while ${this.lastDecision} is pending`)
        }
        return this.next()
    }

    // Change how the engine prompts the user, while a decision is pending : it is sent again under
    // the new settings ( same number, the options it now shows ), or goes by itself when nothing is
    // left to choose, the steps of what follows come instead. Like an answer, which also starts the
    // wait for what the server sends back
    async setPrompting(prompting: EnginePrompting): Promise<EngineOut> {
        this.send({ type: 'settings', ...promptingPatch(prompting) })
        return this.next()
    }

    // Answer the allocation under way at once ( a decision's `allocation` ), in its recipients' order :
    // one decision taken per step the engine asked
    async allocate(decision: number, amounts: number[]): Promise<EngineOut[]> {
        const seat = this.stepper.view?.viewer
        this.send({ type: 'allocate', decision, amounts })
        await this.settled()
        const mine: EngineOut[] = []
        for (
            let head = this.queue[0];
            head?.type == 'decided' && head.seat == seat;
            head = this.queue[0]
        ) {
            mine.push(head)
            this.queue.shift()
        }
        return mine
    }

    // Cast all the votes one way ( a decision's `votes` ) : this one now, the others as their turn
    // comes in this polling ( `advance` takes them )
    async voteAll(decision: number, favor: boolean): Promise<EngineOut> {
        this.send({ type: 'vote_all', decision, favor })
        return this.next()
    }

    // Take back the user's last decision ( when a decision says `undo` ) : the bots' since with it.
    // The decision the game went back to
    async undo(): Promise<number | undefined> {
        this.undoneTo = undefined
        this.send({ type: 'undo', decision: this.lastDecision })
        await this.settled()
        return this.undoneTo
    }
}
