/**
 * Where the rules engine runs : a server ( zvtes-server on engine.krcg.org, docs/protocol.md of
 * zero-vtes ) ; a game created over HTTP, played over a WebSocket. The server's messages ( ./api.ts,
 * generated from its schema ) are translated into EngineOut steps for the driver : one message
 * per decision taken, the table after it, the user's decisions, the end. Copies stand for the
 * engine's ids : a minion is its card's copy, a card in play its copy.
 */

import type {
    CatalogDeck,
    ClaimResponse,
    CreatedGame,
    Event,
    GameSpec,
    Joined,
    OptionView,
    Out,
    SpecError,
    TableView,
} from '@/client/engine/api.ts'
import type { EngineDecidedOut, EngineOut } from '@/client/engine/types.ts'
import { isCryptId } from '@/shared/model/Card.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'

// The engine server : engine.krcg.org, or another one in development ( a local zvtes-server )
const ENGINE_SERVER = import.meta.env.VITE_ENGINE_SERVER ?? 'https://engine.krcg.org'

// The server unreachable, or answering with an error status
function unreachable(status?: number): I18NMessageError {
    return status === undefined ?
            new I18NMessageError(
                msg('engine.errors.unreachable'),
                'The engine server cannot be reached',
            )
        :   new I18NMessageError(
                msg('engine.errors.unreachableStatus', { status }),
                `The engine server cannot be reached : ${status}`,
            )
}

// The decks the engine ships, each with what it is ( a preconstructed deck, a tournament winner )
export async function engineCatalog(): Promise<CatalogDeck[]> {
    const res = await fetch(`${ENGINE_SERVER}/catalog/decks`)
    if (!res.ok) {
        throw unreachable(res.status)
    }
    return res.json()
}

// The library cards the engine plays, by name ( `GET /cards`, its crypt cards left out ) : what a
// play naming a card answers ( a `name_card` option ). Fetched once
let libraryCards: Promise<{ id: number; name: string }[]> | null = null
export function engineLibraryCards(): Promise<{ id: number; name: string }[]> {
    libraryCards ??= fetch(`${ENGINE_SERVER}/cards`).then(async res => {
        if (!res.ok) {
            throw unreachable(res.status)
        }
        const cards: [number, string][] = await res.json()
        return cards.filter(([id]) => !isCryptId(id)).map(([id, name]) => ({ id, name }))
    })
    libraryCards.catch(() => (libraryCards = null))
    return libraryCards
}

// A game the server refuses to create ( a deck it cannot play... )
export class EngineRefused extends I18NMessageError {
    constructor(
        public refusal: SpecError | null,
        text: string,
    ) {
        super(
            msg('engine.errors.refused', { text }),
            `The engine server refused the game : ${text}`,
        )
    }
}

// The game the server no longer holds ( it ended a while ago, or the server restarted )
export class EngineGone extends I18NMessageError {
    constructor() {
        super(msg('engine.errors.gone'), 'The engine server ended the game')
    }
}

// The seat joined from another tab ( a duplicated tab shares its seat ) : the game plays there now,
// never joined again from here ; a refresh takes it back
export class EngineTaken extends I18NMessageError {
    constructor() {
        super(msg('engine.errors.taken'), 'The game was opened in another tab : it plays there now')
    }
}

// The seat of the game under way, kept for the tab : a page refreshed joins it again
const SEAT_STORAGE_KEY = 'engine-seat'
// The seats' names as the table shows them, the bots titled by the decks the server dealt them :
// the server knows only the names the spec sent
type Seat = { game: string; token: string; names?: string[] }

export function savedEngineSeat(): Seat | null {
    try {
        const saved = sessionStorage.getItem(SEAT_STORAGE_KEY)
        return saved ? (JSON.parse(saved) as Seat) : null
    } catch {
        return null
    }
}

function saveSeat(seat: Seat) {
    try {
        sessionStorage.setItem(SEAT_STORAGE_KEY, JSON.stringify(seat))
    } catch {
        // No storage ( a private window ) : a refresh loses the game
    }
}

// Only this game's : another may have started since
function forgetSeat(game: string) {
    try {
        if (savedEngineSeat()?.game == game) {
            sessionStorage.removeItem(SEAT_STORAGE_KEY)
        }
    } catch {
        // No storage
    }
}

// How long to wait before sending again a command refused as too many in a second
const RATE_LIMITED_RETRY = 1000

// The waits before each try to join again a game whose connection dropped ( a sleep, a network
// change ) : the game fails after the last, a minute on ( the server keeps the seat longer )
const REJOIN_DELAYS = [500, 1000, 2000, 4000, 8000, 15000, 30000]

type Told = { events: Event[]; actionEnded: boolean }

export class EngineHost {
    private queue: EngineOut[] = []
    private waiting: VoidFunction[] = []
    // Events told since the last message given to the driver, and whether an action ended among them
    private told: Told = { events: [], actionEnded: false }
    // An action under way, from its `action_starts` to its `action_ends` ( a view may be past them ) ;
    // from the view where no events tell it : the game joined, a position an undo went back to
    private acting = false
    private undone = false
    private view: TableView | null = null
    private lastDecision = -1
    private answered = true
    private failure: Error | null = null
    // The last command sent : sent again when the server refuses it as too many, or after joining
    // again while the server has not answered it ( the dropped connection may have lost it )
    private sent: string | null = null
    // The last message's number : a game joined again resumes after it
    private seq = 0
    private over = false
    // The last command sent again after joining again : refused as stale when the server had it
    private resent = false
    // Told when the connection drops ( true ) and when the game is joined again ( false )
    onConnection?: (lost: boolean) => void
    // The seat taken : its game's seats, and the table as it stands
    private joined: Joined | null = null
    // A failure that says nothing of the game ( the server out of reach ) : its seat kept
    private unreachable = false
    // Joined again from a refreshed page ( resume ), not yet seated
    private resuming = false
    // A refreshed page told the game again from its first message, to rebuild the table and its log.
    // Two `join`s are sent : a plain one, whose answer ( the table as it stands, the pending decision )
    // is only read for where the game is, the last message's number ( replayTo ) ; then one after 0,
    // which the server answers with every message from the first up to that one. A server that no
    // longer holds the first ( too many messages, a restart ) answers it from the table as it stands
    // again : nothing is replayed then
    private replayAsked = false
    private replayTo = 0
    // The replay under way : its decisions were answered already, up to the last one ( replayTo )
    private replaying = false

    private constructor(
        private game: string,
        private token: string,
        private ws: WebSocket,
    ) {}

    // A game created on the server, the user's seat joined ( the table as it was dealt ), and each
    // seat's deck the server dealt ( by its catalog name, null for a deck sent )
    static async create(spec: GameSpec): Promise<{ host: EngineHost; dealt: (string | null)[] }> {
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
        const ws = await EngineHost.open(created.game)
        const host = new EngineHost(created.game, token, ws)
        host.join(ws)
        saveSeat({ game: created.game, token })
        try {
            await host.seated()
            return { host, dealt: created.dealt }
        } catch (failure) {
            forgetSeat(created.game)
            throw failure
        }
    }

    // The seats' names as the table shows them, kept for a refresh ( see Seat )
    rememberNames(names: string[]) {
        saveSeat({ game: this.game, token: this.token, names })
    }

    // The tab's game joined again ( the page refreshed ) : the pending decision next, after the game
    // told again from its start when `replay` asks it ( see replayAsked ), else from the table as it
    // stands ; forgotten unless the server was out of reach ( a later refresh tries again )
    static async resume(seat: Seat, replay = false): Promise<{ host: EngineHost; joined: Joined }> {
        let ws: WebSocket
        try {
            ws = await EngineHost.open(seat.game)
        } catch (e) {
            if (await EngineHost.gone(seat.game)) {
                forgetSeat(seat.game)
                throw new EngineGone()
            }
            throw e
        }
        const host = new EngineHost(seat.game, seat.token, ws)
        host.resuming = true
        host.replayAsked = replay
        host.join(ws)
        try {
            return { host, joined: await host.seated() }
        } catch (failure) {
            if (!host.unreachable && !(failure instanceof EngineTaken)) {
                forgetSeat(seat.game)
            }
            throw failure
        }
    }

    // The table the game was joined at, once it is
    get joinedView(): TableView | undefined {
        return this.joined?.view
    }

    // The seat taken : the table as it stands. The game's steps follow it, queued for the driver.
    // The connection is closed when the seat could not be taken
    private async seated(): Promise<Joined> {
        while (!this.joined) {
            if (this.failure) {
                this.over = true
                this.ws.close()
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

    // The game left ( another started, the table reset ) : ended on the server, or it would count as
    // live until its idle timeout and hold a deploy ; its connection closed, never joined again.
    // A socket down leaves it to the timeout
    close() {
        if (!this.over && this.ws.readyState == WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'leave' }))
        }
        this.over = true
        this.ws.close()
        forgetSeat(this.game)
    }

    private static async open(game: string): Promise<WebSocket> {
        const ws = new WebSocket(`${ENGINE_SERVER.replace(/^http/, 'ws')}/games/${game}/ws`)
        await new Promise<void>((resolve, reject) => {
            ws.onopen = () => resolve()
            ws.onerror = () => reject(unreachable())
        })
        return ws
    }

    // The seat taken on this connection : from the start, or after the last message received
    private join(ws: WebSocket) {
        this.ws = ws
        ws.onmessage = e => this.receive(JSON.parse(e.data) as Out)
        ws.onclose = () => void this.rejoin()
        const after = this.seq > 0 ? { after: this.seq } : {}
        ws.send(JSON.stringify({ type: 'join', token: this.token, ...after }))
        // See replayAsked : a connection dropped before the replay starts fails the resume
        if (this.replayAsked) {
            ws.send(JSON.stringify({ type: 'join', token: this.token, after: 0 }))
        }
    }

    // A dropped connection : the game joined again, the server sending again what followed the last
    // message received, and the last command sent again ( see resent )
    private async rejoin() {
        if (this.over || this.failure) {
            return
        }
        // A resume dropped before the seat was taken : the menu tells it at once, no table to wait on
        // ( a new game's first join is retried as any other )
        if (this.resuming && !this.joined) {
            this.unreachable = true
            this.fail(unreachable())
            return
        }
        this.onConnection?.(true)
        for (const delay of REJOIN_DELAYS) {
            await new Promise(resolve => setTimeout(resolve, delay))
            // The game left meanwhile ( close )
            if (this.over) {
                return
            }
            let ws: WebSocket
            try {
                ws = await EngineHost.open(this.game)
            } catch {
                // The game gone ( the server restarted ) : no use trying again
                if (await EngineHost.gone(this.game)) {
                    forgetSeat(this.game)
                    this.fail(new EngineGone())
                    return
                }
                continue
            }
            if (this.over) {
                ws.close()
                return
            }
            this.join(ws)
            if (this.sent) {
                this.resent = true
                ws.send(this.sent)
            }
            this.onConnection?.(false)
            return
        }
        this.fail(unreachable())
    }

    private fail(error: Error) {
        this.failure ??= error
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
        this.wake()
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

    // Whether the server answers that the game is not there any more ( false while it is out of reach )
    private static async gone(game: string): Promise<boolean> {
        try {
            const res = await fetch(`${ENGINE_SERVER}/games/${game}/ws`)
            return res.status == 404
        } catch {
            return false
        }
    }

    private send(command: object) {
        this.answered = true
        this.resent = false
        this.sent = JSON.stringify(command)
        if (this.ws.readyState == WebSocket.OPEN) {
            this.ws.send(this.sent)
        }
    }

    // Where a message stands in a replay ( see replayAsked ) : false for the plain `join`'s answer,
    // only read for its last number. The replay starts at a message numbered back from there ( the
    // first ) ; its last one ( the pending decision ) is the game's own again
    private replayFrom(m: Out): boolean {
        if (this.replayAsked && m.seq > 0 && m.type != 'error') {
            if (this.replayTo == 0 || (m.seq > this.replayTo && m.type != 'joined')) {
                this.replayTo = m.seq
                return false
            }
            this.replayAsked = false
            this.replaying = m.seq <= this.replayTo
        }
        if (this.replaying && m.seq >= this.replayTo) {
            this.replaying = false
        }
        return true
    }

    private receive(m: Out) {
        if (!this.replayFrom(m)) {
            return
        }
        if (m.seq > 0) {
            this.seq = m.seq
            this.sent = null
        }
        switch (m.type) {
            case 'joined':
                this.view = m.view
                this.acting = !!m.view.action
                // The first one is kept : the table the steps to come follow from
                this.joined ??= m
                this.wake()
                break
            case 'events': {
                if (m.view) {
                    this.view = m.view
                }
                this.events(m.events, m.view)
                if (m.view && this.undone) {
                    this.acting = !!m.view.action
                    this.undone = false
                }
                break
            }
            case 'decision': {
                this.view = m.view
                if (this.undone) {
                    this.acting = !!m.view.action
                    this.undone = false
                }
                // Answered before the page refresh ( the pending one ends the replay, not part of it ) :
                // the table as it found it, its answer the decision taken next
                if (this.replaying) {
                    this.push({ type: 'ran', ...this.take(), view: m.view })
                    break
                }
                // Sent again when the game is joined again : keep the pending decision
                if (m.decision == this.lastDecision && (!this.answered || this.resent)) {
                    break
                }
                this.queue = this.queue.filter(
                    o => o.type != 'decision' || o.decision != m.decision,
                )
                this.lastDecision = m.decision
                this.push({ ...m, ...this.take() })
                break
            }
            case 'over':
                this.over = true
                forgetSeat(this.game)
                this.view = m.view
                this.push({
                    type: 'over',
                    reason: m.reason,
                    vps: m.vp_halves.map(v => v / 2),
                    ...this.take(),
                    view: m.view,
                })
                break
            case 'error':
                if (m.error == 'rate_limited') {
                    const sent = this.sent
                    setTimeout(() => {
                        if (sent && this.sent == sent) {
                            if (this.ws.readyState == WebSocket.OPEN) {
                                this.ws.send(sent)
                            }
                        }
                    }, RATE_LIMITED_RETRY)
                    break
                }
                // The command sent again after joining again, which the server had taken already
                if (this.resent && m.error == 'stale') {
                    this.resent = false
                    break
                }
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
    }

    private take(): Told {
        const taken = this.told
        this.told = { events: [], actionEnded: false }
        return taken
    }

    // One message's events : a step is its decision and what it did up to the next decision, the
    // message's view the table after all of it. The run before a decision comes in a message of
    // its own, with the table as that decision finds it ; without a view ( before the user's own
    // decision ) it is told with that decision
    private events(events: Event[], view: TableView | null | undefined) {
        // The table as the message leaves it : joined before any step is told
        const table = this.view
        if (!table) {
            this.fail(new Error('Steps told before the table was joined'))
            return
        }
        // Where the events go : the step being told, else what the next message will carry
        let into: Told = this.told
        let stepped = false
        for (const e of events) {
            if (e.kind == 'undone') {
                this.queue = []
                this.told = into = { events: [], actionEnded: false }
                this.undone = true
                stepped = false
                continue
            }
            if (e.kind == 'decided' || e.kind == 'auto_passed') {
                if (e.decision == this.lastDecision && !this.answered) {
                    this.answered = true
                }
                const choice: OptionView =
                    e.kind == 'decided' ?
                        { ...e.choice, text: e.text ?? e.choice.text ?? '' }
                    :   { index: 0, kind: 'pass', text: 'Pass' }
                const declares =
                    choice.kind == 'take_action' ||
                    (choice.effects ?? []).some(
                        effect => effect.kind == 'action' && !!effect.action,
                    )
                const step: EngineDecidedOut = {
                    type: 'decided',
                    decision: e.decision,
                    seat: e.seat,
                    window: e.window,
                    choice,
                    events: [],
                    actionEnded: false,
                    duringAction: this.acting || declares,
                    view: table,
                }
                this.push(step)
                into = step
                stepped = true
                continue
            }
            if (e.kind == 'action_starts') {
                this.acting = true
            }
            if (e.kind == 'action_ends') {
                this.acting = false
                into.actionEnded = true
            }
            into.events.push(e)
        }
        if (!stepped && view) {
            this.push({ type: 'ran', ...this.take(), view })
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

    // The steps a resume replays ( see replayAsked ), once all of them are told : taken out of the
    // queue, the pending decision left in it. None when no replay was asked or the server had none
    async replayed(): Promise<EngineOut[]> {
        while (this.replayAsked || this.replaying) {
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

    // Answer the allocation under way at once ( a decision's `allocation` ), in its recipients' order :
    // one decision taken per step the engine asked
    async allocate(decision: number, amounts: number[]): Promise<EngineOut[]> {
        const seat = this.view?.viewer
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

    // Take back the user's last decision ( when a decision says `undo` ) : the bots' since with it
    async undo(): Promise<void> {
        this.send({ type: 'undo', decision: this.lastDecision })
        await this.settled()
    }
}
