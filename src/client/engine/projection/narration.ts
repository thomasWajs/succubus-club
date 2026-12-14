/**
 * What the engine's events tell, told as the mutations a player would do, in the order of the
 * events : the log and the animations tell what happened, where the diff ( see diff.ts ) only knows
 * what changed. It is applied on the table as it was before the step, and the diff brings it to
 * the view what the narration did not cover.
 */

import { gameMutations } from '@/shared/state/gameMutations.ts'
import type { Card } from '@/shared/model/Card.ts'
import type { LogWindowMarker } from '@/shared/types/history.ts'
import type { Cause, Event, OptionView, TableView, Zone } from '@/client/engine/api.ts'
import type { TableLookup } from '@/client/engine/types.ts'
import type { Reason, TableDiff } from '@/client/engine/projection/diff.ts'

type EventOf<Kind extends Event['kind']> = Extract<Event, { kind: Kind }>

// The kinds whose text is said otherwise ( the turn, the draws, the pool, the blood and the Edge have
// a log line of SC's, a card resolving has its own handler ) : every other event with a text is
// logged in the engine's words
const TOLD_ELSEWHERE = new Set<Event['kind']>(['turn', 'draw', 'pool', 'blood', 'edge', 'resolved'])

// What a card resolving does, in the engine's words : the text after "X resolves:", none when it
// says no more than that it resolves
const RESOLVES = ' resolves: '

function resolvedEffects(event: EventOf<'resolved'>): string | undefined {
    const at = event.text?.indexOf(RESOLVES) ?? -1
    return at < 0 ? undefined : event.text?.slice(at + RESOLVES.length)
}

// What the engine says of a blocked action ( "X's action is blocked by Y" ), which `action_blocked`
// told as it happened
const BLOCKED_BY = ' is blocked by '

// What an event says, in the engine's words. The end of a blocked action says no more than that the
// action ends : who blocked it was told by `action_blocked`, ahead of the combat. The other ends
// keep their words ( the outcome, an oust ), and so does a block with no blocker named
function wordsOf(event: Event): string | undefined {
    const text = event.text ?? undefined
    if (event.kind == 'action_ends' && event.outcome == 'blocked' && event.blocker != null) {
        const at = text?.indexOf(BLOCKED_BY) ?? -1
        if (text && at >= 0) {
            return `${text.slice(0, at)} ends`
        }
    }
    return text
}

// The seat an event is about, when it names one : whose line it is
function seatOf(event: Event): number | undefined {
    return 'seat' in event && typeof event.seat == 'number' ? event.seat : undefined
}

// What an event opens or closes : an action, a combat, a referendum ( no event tells it begins : its
// first state does )
function windowOf(event: Event, isReferendumOpen: boolean): LogWindowMarker | undefined {
    switch (event.kind) {
        case 'action_starts':
            return { kind: 'action', role: 'start' }
        case 'action_ends':
            return { kind: 'action', role: 'end' }
        case 'combat_begins':
            return { kind: 'combat', role: 'start' }
        case 'combat_ends':
            return { kind: 'combat', role: 'end' }
        case 'referendum_state':
            return isReferendumOpen ? undefined : { kind: 'referendum', role: 'start' }
        case 'referendum_ends':
            return { kind: 'referendum', role: 'end' }
        default:
            return undefined
    }
}

export class TableNarration {
    // The seats out of the game by a withdrawal, as the events told it : the view shows one back
    // when an undo took the withdrawal back
    private withdrawn = new Set<number>()
    // The cards drawn by the step, by the seat and pile they came from, in the order of the draws :
    // the projection gives them the copy the view numbers them with
    private drawn = new Map<string, Card[]>()

    constructor(
        private diff: TableDiff,
        private lookup: TableLookup,
    ) {}

    /**
     * The events of a step, in order : a turn begun is told as it comes, so that what it does
     * ( unlocks, draws ) is logged in it ; a withdrawal before the pool it takes with it, which
     * would else be taken for an oust ( SC's pool at 0 ousts, and gives its VP to the predator ).
     * `choice` is the decision the step took, which the events do not repeat
     */
    events(events: Event[], activeSeat: number, choice?: OptionView) {
        this.drawn.clear()
        // The seat who has the turn : the author of what no one does
        let active = activeSeat
        // The events another one told for ( the blood of a transfer, told with its pool )
        const told = new Set<Event>()
        // A referendum in progress : its first state is its start
        let isReferendumOpen = this.diff.isWindowOpen('referendum')
        events.forEach((event, index) => {
            if (told.has(event)) {
                return
            }
            switch (event.kind) {
                case 'turn':
                    active = event.active
                    this.diff.changeTurn(event.turn, event.active)
                    this.unlock(event.active, events.slice(index + 1))
                    break
                case 'phase':
                    this.diff.changePhase(event.phase, active)
                    break
                case 'edge':
                    this.diff.changeEdge(event.seat ?? undefined, active)
                    break
                case 'withdrew':
                    this.withdraw(event.seat, true)
                    break
                case 'draw':
                    this.draw(event)
                    break
                case 'pool':
                    this.pool(event, events.slice(index + 1), told)
                    break
                case 'blood':
                    this.blood(event)
                    break
                case 'counters':
                    this.counters(event)
                    break
                case 'locked':
                    this.lock(event)
                    break
                case 'resolved':
                    this.resolved(event, active)
                    break
                case 'card_moves':
                    this.moved(event, choice)
                    break
            }
            // What no mutation told is the engine's own words. The line of an action, combat or
            // referendum beginning or ending opens or closes its window
            isReferendumOpen = this.tellWords(event, active, isReferendumOpen)
        })
    }

    // The engine's own words of an event, when no mutation told them. Whether a referendum is in
    // progress after it
    private tellWords(event: Event, active: number, isReferendumOpen: boolean): boolean {
        const text = wordsOf(event)
        if (!text || TOLD_ELSEWHERE.has(event.kind)) {
            return isReferendumOpen
        }
        const window = windowOf(event, isReferendumOpen)
        this.diff.say(text, seatOf(event) ?? active, window)
        return window?.kind == 'referendum' ? window.role == 'start' : isReferendumOpen
    }

    // A withdrawal the view no longer shows : the engine's undo took it back
    undone(view: TableView) {
        for (const seat of [...this.withdrawn]) {
            if (!view.seats.find(viewSeat => viewSeat.seat == seat)?.ousted) {
                this.withdraw(seat, false)
            }
        }
    }

    /**
     * The card the step drew from a pile of a seat, one per call, in the order it drew them : the
     * one a `card_moves` out of that pile is about
     */
    drawnFrom(seat: number, zone: Zone): Card | undefined {
        return this.drawn.get(`${seat}/${zone}`)?.shift()
    }

    private withdraw(seat: number, withdraws: boolean) {
        const player = this.lookup.player(seat)
        if (withdraws) {
            this.withdrawn.add(seat)
        } else {
            this.withdrawn.delete(seat)
        }
        if (player.isOusted != withdraws) {
            this.diff.project(gameMutations.withdraw.createMutation(player, { player, withdraws }))
        }
    }

    /**
     * The pool a seat has after the event. A transfer is SC's influence ( or retro ) : the pool and
     * the blood of the vampire it goes to at once, rather than the two changes the events tell ( the
     * log has one line, not a pair ). The blood is told after the pool : it is looked for, and told
     * with it
     */
    private pool(event: EventOf<'pool'>, following: Event[], told: Set<Event>) {
        const player = this.lookup.player(event.seat)
        if (event.cause?.rule == 'transfer') {
            const blood = following.find(
                (other): other is EventOf<'counters'> =>
                    other.kind == 'counters' &&
                    other.cause?.rule == 'transfer' &&
                    other.slot?.seat == event.seat &&
                    other.delta == -event.delta &&
                    !told.has(other),
            )
            const card = blood?.slot ? this.lookup.uncontrolled(blood.slot) : undefined
            if (blood && card) {
                told.add(blood)
                this.diff.project(
                    gameMutations.influence.createMutation(player, { card, amount: blood.delta }),
                )
                return
            }
        }
        const amount = Math.max(0, event.pool) - player.pool
        if (amount != 0) {
            this.diff.project(
                gameMutations.changePool.createMutation(player, { player, amount }),
                false,
                this.reason(event.cause),
            )
        }
    }

    // What a change comes from : the card the event names when the table knows it, else the rule
    private reason(cause?: Cause | null): Reason | undefined {
        const copy = cause?.card?.copy
        const card = copy != null ? this.lookup.card(copy) : undefined
        if (card && cause) {
            return { card, isCost: cause.kind == 'cost' }
        }
        return cause?.rule ? { rule: cause.rule } : undefined
    }

    // The cards a draw takes off the top of the pile : SC draws the first card of its pile
    private draw(event: EventOf<'draw'>) {
        const player = this.lookup.player(event.seat)
        const zone: Zone = event.crypt ? 'crypt' : 'library'
        const pile = event.crypt ? player.crypt : player.library
        for (let drawn = 0; drawn < event.n && !pile.isEmpty; drawn++) {
            const key = `${event.seat}/${zone}`
            this.drawn.set(key, [...(this.drawn.get(key) ?? []), pile.firstCard])
            if (event.crypt) {
                this.diff.project(gameMutations.drawCrypt.createMutation(player, { player }))
            } else {
                this.diff.project(gameMutations.drawLibrary.createMutation(player, { player }))
            }
        }
    }

    // The blood of a minion in play, to the amount the event says. What is not on the table yet is
    // the diff's
    private blood(event: EventOf<'blood'>) {
        const card = this.lookup.card(event.minion)
        if (!card?.isIn.play || card.blood == event.blood) {
            return
        }
        this.diff.project(
            gameMutations.changeBlood.createMutation(card.controller, {
                card,
                amount: event.blood - card.blood,
            }),
            false,
            this.reason(event.cause),
        )
    }

    // The counters of a card in play, not a minion ( the view counts a minion's corruption as its
    // markers ), or the blood of an uncontrolled vampire, where it is by its place
    private counters(event: EventOf<'counters'>) {
        if (event.slot) {
            const vampire = this.lookup.uncontrolled(event.slot)
            if (vampire?.isIn.uncontrolled && vampire.blood != event.counters) {
                this.diff.project(
                    gameMutations.changeBlood.createMutation(vampire.controller, {
                        card: vampire,
                        amount: event.counters - vampire.blood,
                    }),
                    false,
                    this.reason(event.cause),
                )
            }
            return
        }
        const card = this.lookup.card(event.copy)
        if (!card?.isIn.play || card.isMinion() || card.greenCounter == event.counters) {
            return
        }
        this.diff.project(
            gameMutations.changeCounter.createMutation(card.controller, {
                card,
                color: 'green',
                amount: event.counters - card.greenCounter,
            }),
            false,
            this.reason(event.cause),
        )
    }

    /**
     * A card resolving. Right after its play, it is a detail of the line of its play, and nothing
     * when it says no more than "resolves" ; else the engine's words, in a line of their own
     */
    private resolved(event: EventOf<'resolved'>, active: number) {
        const card = this.lookup.card(event.card.copy)
        if (card && this.diff.resolvesAfterPlay(card, resolvedEffects(event))) {
            return
        }
        if (event.text) {
            this.diff.say(event.text, event.seat ?? active)
        }
    }

    private lock(event: EventOf<'locked'>) {
        const card = this.lookup.card(event.copy)
        if (!card?.isIn.play || card.isLocked == event.locked) {
            return
        }
        this.diff.project(
            gameMutations.setLock.createMutation(card.controller, {
                card,
                newValue: event.locked,
            }),
        )
    }

    /**
     * A card of a hand put at the bottom of its library, which the engine tells by the choice that
     * did it ( the move does not say the bottom from the top ). The card is gone from the view once
     * it is in the library, so it is made stale there, as any card the view no longer shows ( the
     * log still names it ). The other moves bring the card where the view has it
     */
    private moved(event: EventOf<'card_moves'>, choice?: OptionView) {
        if (event.from.zone == 'hand' && event.to.zone == 'library' && choice?.kind == 'bottom') {
            const card = this.lookup.card(event.card.copy)
            if (card?.isIn.hand) {
                const player = this.lookup.player(event.to.seat)
                this.diff.project(
                    gameMutations.moveToBottom.createMutation(player, {
                        card,
                        toCardRegion: player.library,
                    }),
                )
                return
            }
        }
        this.lookup.moved(event)
    }

    /**
     * The unlock phase, which the engine tells by the cards it unlocks right after the turn begun :
     * SC's `UnlockAll` when they are all the player's locked cards, else a lock each. Those the
     * table does not know yet are left to the diff
     */
    private unlock(seat: number, following: Event[]) {
        const first = following.findIndex(event => event.kind != 'locked')
        const unlocked = (first < 0 ? following : following.slice(0, first)).flatMap(event =>
            event.kind == 'locked' && !event.locked ? [this.lookup.card(event.copy)] : [],
        )
        const cards = unlocked.flatMap(card => card ?? [])
        if (cards.length == 0 || cards.length != unlocked.length) {
            return
        }
        const player = this.lookup.player(seat)
        const locked = player.allCardRegions.flatMap(region => region.cards).filter(c => c.isLocked)
        if (locked.length == cards.length && locked.every(card => cards.includes(card))) {
            this.diff.project(gameMutations.unlockAll.createMutation(player, { player }))
            return
        }
        for (const card of cards.filter(card => card.isLocked)) {
            this.diff.project(
                gameMutations.setLock.createMutation(player, { card, newValue: false }),
            )
        }
    }
}
