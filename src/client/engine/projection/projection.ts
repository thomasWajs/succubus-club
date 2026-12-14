/**
 * Projection of the rules engine's table ( the server's TableView ) onto the game state.
 *
 * The engine is the authority : after each of its messages, the game state is
 * brought to what the view shows. What a player would do by hand goes through
 * the usual GameMutations ( moves, counters, locks, pool, the Edge, turn and
 * phase ), so the log and the animations tell what happened ( see diff.ts ). The
 * bookkeeping a player never does ( creating the cards, learning or forgetting
 * their identity, the order of a stack ) is written directly, like a resync.
 *
 * The engine identifies each physical card by a `copy` number, stable across
 * views : each copy maps to one Card. A card the view leaves unnumbered ( a
 * back ) is given a key of its seat, zone and place, stable while it stays
 * there.
 */

import { GameState } from '@/shared/state/gameState.ts'
import { Player } from '@/shared/model/Player.ts'
import { Card, CryptCard, LibraryCard } from '@/shared/model/Card.ts'
import { AnyCardRegion, CardOid, PlayerOid } from '@/shared/types/model.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { generateCardOid } from '@/shared/state/ids.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { TableDiff } from '@/client/engine/projection/diff.ts'
import { TableNarration } from '@/client/engine/projection/narration.ts'
import { CopyIndex, PlacementIndex } from '@/client/engine/projection/indexes.ts'
import { Layout, placementPosition } from '@/client/engine/projection/layout.ts'
import {
    backCopy,
    backOf,
    PILE_ZONES,
    Placement,
    readView,
    Spot,
    Stack,
} from '@/client/engine/projection/placements.ts'
import { combatText } from '@/client/engine/projection/texts.ts'
import type {
    Copy,
    EngineCombat,
    EngineLayout,
    EnginePosition,
    EngineRoles,
} from '@/client/engine/types.ts'
import { optionNaming } from '@/client/engine/optionKinds.ts'
import { engineModeAsDisciplineUses } from '@/client/engine/labels.ts'
import type { DisciplineUse } from '@/shared/types/state.ts'
import { nextTick } from 'vue'
import type { Event, OptionView, SlotRef, TableView, Target, Zone } from '@/client/engine/api.ts'

type EventOf<Kind extends Event['kind']> = Extract<Event, { kind: Kind }>

// The places where a card goes to the spot the user dropped it at
const DROPPED_SPOTS = [Spot.InPlay, Spot.Minion, Spot.Limbo]

/**
 * The minion that plays the card of a step, when the choice names one ( "play X with Y" ), by the
 * copy of the card : it is the card the step moves out of the hand, which the choice names by its
 * id, the engine telling its copy with the move
 */
function minionsPlaying(events: Event[], choice?: OptionView): Map<Copy, Copy> {
    const minions = new Map<Copy, Copy>()
    const played = choice?.card
    if (choice?.kind != 'play' || choice.actor == null || !played) {
        return minions
    }
    for (const event of events) {
        if (
            event.kind == 'card_moves' &&
            event.from.zone == 'hand' &&
            event.card.copy != null &&
            (played.copy != null ? event.card.copy == played.copy : event.card.id == played.id)
        ) {
            minions.set(event.card.copy, choice.actor)
        }
    }
    return minions
}

/**
 * The copies whose move the log does not tell with SC's "Move X from Y to Z" : the engine tells it
 * in words ( "Vessel comes into play on Whisper" ), or the play told it already : a card played
 * that goes to the ash heap ( a combat card, a master, an action modifier, a reaction ) is not put
 * in play, it is discarded as it is played
 */
function silentMoves(events: Event[]): Set<Copy> {
    const silent = new Set<Copy>()
    for (const event of events) {
        if (
            event.kind == 'card_moves' &&
            event.from.zone == 'limbo' &&
            event.to.zone == 'ash_heap' &&
            event.card.copy != null
        ) {
            silent.add(event.card.copy)
        }
        if (!event.text) {
            continue
        }
        switch (event.kind) {
            case 'enters_play':
            case 'leaves_play':
            case 'moves':
                if (event.card.copy != null) {
                    silent.add(event.card.copy)
                }
                break
            case 'torpor':
            case 'incapacitated':
                silent.add(event.minion)
                break
        }
    }
    return silent
}

/**
 * A hand as the user arranged it : kept as long as its cards stay in it, the cards that came in
 * after them, in the order the engine has them
 */
function keepArrangement(arranged: CardOid[], current: CardOid[]): CardOid[] {
    const present = new Set(current)
    const kept = arranged.filter(oid => present.has(oid))
    const keptSet = new Set(kept)
    return [...kept, ...current.filter(oid => !keptSet.has(oid))]
}

// The last event of the step moving each copy
function lastMoves(events: Event[]): Map<Copy, Event> {
    const moves = new Map<Copy, Event>()
    for (const event of events) {
        if (event.kind == 'card_moves' && event.card.copy != null) {
            moves.set(event.card.copy, event)
        }
    }
    return moves
}

export class Projection {
    private cards = new CopyIndex()
    // The order of the stacks, as the view shows them
    private stacks: Stack[] = []
    // The viewer's seat
    private viewer: number | undefined
    // Where each copy was in the previous view ( spot and host ) : a card that
    // changes spot without changing region is moved too ( played, then attached )
    private spots = new Map<Copy, string>()
    // Where each copy is in the last view
    private placements = new Map<Copy, Placement>()
    // The last view's places by how an option names them, read when first asked
    private lookup: PlacementIndex | undefined
    // What changes the game state, by the mutations a player would do
    private diff: TableDiff
    // What the events of a step tell, in their order
    private narration: TableNarration
    // The minion playing the card a step plays, by the copy of the card
    private playedBy = new Map<Copy, Copy>()
    // The Disciplines the card a step plays is played with
    private playedWith: DisciplineUse[] = []
    // Where each copy is in the view of the step : the last view, once the events are told
    private incoming = new Map<Copy, Placement>()
    // The last move of the step for each copy : the one that brings the card where the view has it
    private lastMoves = new Map<Copy, Event>()
    // The copies whose move is applied without a line of SC's ( see silentMoves )
    private silent = new Set<Copy>()
    // The cards a stack moved by the events is remounted on
    private remounted = new Set<CardOid>()
    // Where the user dropped the cards they play or bring out : the engine says where a card goes,
    // never at which coordinates, so the card lands there when the engine moves it
    private drops = new Map<CardOid, { x: number; y: number }>()
    // The cards of the hand shown where the user dropped them while the choice about them is still
    // to make, with their place in the hand
    private previews = new Map<CardOid, number>()

    // playersOid : by engine seat. The players are always read through the
    // game state, to stay reactive.
    constructor(
        private gameState: GameState,
        private playersOid: PlayerOid[],
    ) {
        this.diff = new TableDiff(gameState, this)
        this.narration = new TableNarration(this.diff, this)
    }

    // The card of a copy, if on the table
    card(copy: Copy | null | undefined): Card | undefined {
        if (copy === null || copy === undefined) {
            return undefined
        }
        const oid = this.cards.get(copy)
        return oid ? this.gameState.cards[oid] : undefined
    }

    // The card or Methuselah a target names
    target(target: Target | null | undefined): Card | Player | undefined {
        return (
            target?.kind == 'card' ? this.card(target.copy)
            : target?.kind == 'seat' ? this.player(target.seat)
            : undefined
        )
    }

    // A card an option names : a card on the table by its copy ; a card in hand by its id
    // ( copies alike in hand are one option : the first of them ), or stored on a card in play
    cardRef(ref: OptionView['card']): Card | undefined {
        if (!ref) {
            return undefined
        }
        if (ref.copy != null) {
            return this.card(ref.copy)
        }
        const places = this.places()
        const viewer = this.viewerPlayer()
        return this.card(
            ref.from != null ? places.storedOn(ref.from, ref.id)
            : viewer ? places.inHand(viewer.oid, ref.id)
            : undefined,
        )
    }

    private places(): PlacementIndex {
        this.lookup ??= new PlacementIndex(this.placements)
        return this.lookup
    }

    private viewerPlayer(): Player | undefined {
        return this.viewer === undefined ? undefined : this.player(this.viewer)
    }

    /**
     * What an option names, by role, as SC's table reads it : the uncontrolled vampire a transfer
     * goes to is its card ; the minion taking an action is the option's minion ( its menu ) ; a
     * minion or a card chosen is its target.
     */
    roles(option: OptionView): EngineRoles {
        const roles: EngineRoles = {
            card: this.cardRef(option.card),
            minion: this.card(option.minion),
            actor: this.card(option.actor),
            target: this.target(option.target),
        }
        switch (optionNaming(option)) {
            case 'minionActs':
                return { ...roles, minion: roles.actor, actor: undefined }
            case 'minionTarget':
                return { ...roles, minion: undefined, target: roles.minion }
            case 'cardTarget':
                return { ...roles, target: roles.card }
            case 'uncontrolled':
                return (
                    option.target?.kind == 'card' ?
                        { ...roles, card: this.card(option.target.copy), target: undefined }
                    : option.slot ?
                        { ...roles, card: this.uncontrolled(option.slot), target: undefined }
                    :   roles
                )
        }
        return roles
    }

    // An uncontrolled vampire by its place : another seat's is face down, unnamed
    uncontrolled(slot: SlotRef): Card | undefined {
        return this.card(this.places().uncontrolledAt(this.player(slot.seat).oid, slot.slot))
    }

    /**
     * The cards alike to this one, itself included : the copies of the same
     * card in the same hand, or stored on the same card. The engine offers one
     * choice for them all, about the first copy ( any of them is the same ).
     */
    alike(card: Card): Card[] {
        const copy = this.cards.copyOf(card.oid)
        const alike = copy === undefined ? [] : this.places().alike(copy)
        const cards = alike.flatMap(other => this.card(other) ?? [])
        return cards.length > 0 ? cards : [card]
    }

    player(seat: number): Player {
        return this.gameState.players[this.playersOid[seat]]
    }

    // The combat under way as the central box tells it, seen from a seat
    combat(view: TableView, seat: number): EngineCombat | null {
        return combatText(view, seat, this)
    }

    /**
     * The table after a step : the events told with it ( a decision's effects, or the run before a
     * decision ), and the choice it was, when it's a decision. The events narrated come first, in
     * their order ( a turn begun : what it did, unlocks and draws, is logged in it ) ; the rest is
     * brought to the view
     */
    apply(view: TableView, before: Event[] = [], choice?: OptionView) {
        // Back in the hand, where the engine has it : its own move of the card comes next
        this.unpreview()
        // Read first : a card moved by an event is brought to where this view has it, as the event
        // comes. The lookups of the events stay on the previous view until they are told
        const read = readView(view, seat => this.player(seat))
        const placements = read.placements
        // The hand as the user has it, before the step moves cards in or out of it
        const arranged = this.handOf(read.viewer)?.cardsOid.slice() ?? []
        this.incoming = placements
        this.viewer = read.viewer
        this.playedBy = minionsPlaying(before, choice)
        this.playedWith = choice?.kind == 'play' ? engineModeAsDisciplineUses(choice.mode) : []
        this.lastMoves = lastMoves(before)
        this.silent = silentMoves(before)
        if (choice?.kind == 'influence_out' && choice.slot) {
            this.influenceOut(choice.slot, view)
        }

        this.narration.events(before, view.active, choice)
        this.narration.undone(view)

        this.stacks = read.stacks
        this.placements = placements
        this.lookup = undefined

        this.removeGone(placements)
        for (const [copy, placement] of placements) {
            if (!this.cards.has(copy)) {
                this.create(copy, placement)
            }
        }
        this.learn(placements)
        this.move(placements)
        this.order(arranged)
        this.diff.setProperties(placements)
        this.diff.setMinions(placements)
        useEngineStore().limbo = [...placements]
            .filter(([, placement]) => placement.spot == Spot.Limbo)
            .flatMap(([copy]) => this.card(copy)?.oid ?? [])
        useEngineStore().chips = Object.fromEntries(
            [...placements].flatMap(([copy, placement]) => {
                const oid = this.card(copy)?.oid
                return oid && placement.chips?.length ? [[oid, placement.chips]] : []
            }),
        )
        this.diff.setSeats(view)
        this.diff.setTurn(view)
        this.diff.setAction(view)
        this.diff.setReferendum(view)
    }

    /**
     * The action and the referendum of `view` put on the state, nothing else of it : a scene kept
     * up after its end, over a table that moved on, then the table's own again
     */
    showScene(view: TableView) {
        this.diff.setAction(view)
        this.diff.setReferendum(view)
    }

    /**
     * The table the game was joined at, before any step : the deal of a new game, the table as it
     * stands for a game taken back. What led to it is not told, so it is brought there without a log
     * line ( pools, turn, phase, Edge ) ; every step after it is logged from it
     */
    begin(view: TableView) {
        this.diff.beginning = true
        try {
            this.apply(view)
        } finally {
            this.diff.beginning = false
        }
    }

    // The Methuselah who has the impulse : the one the engine asks now
    setImpulse(seat: number) {
        if (this.gameState.action) {
            this.gameState.action.impulsePlayer = this.player(seat)
        }
    }

    // The time limit ends the game : half a VP for each player still in it
    reachTimeLimit() {
        this.diff.reachTimeLimit()
    }

    /**
     * Bookkeeping : cards, identities, order of the stacks
     */

    /**
     * A vampire brought out of an uncontrolled region the view hides : its back there, numbered by
     * its place, is the minion's copy now, and the backs after it move up a place. Else its card
     * would stay there as the next vampire's, with its blood, and the minion would be a new card
     */
    private influenceOut(slot: SlotRef, view: TableView) {
        const seat = view.seats.find(viewSeat => viewSeat.seat == slot.seat)
        const fresh = (seat?.ready ?? []).flatMap(minion =>
            minion.card.copy != null && !this.cards.has(minion.card.copy) ? [minion.card.copy] : [],
        )
        const back = (rank: number) => backCopy(slot.seat, 'uncontrolled', rank)
        if (fresh.length != 1 || !this.cards.has(back(slot.slot))) {
            return
        }
        this.renumber(back(slot.slot), fresh[0])
        for (let rank = slot.slot + 1; this.cards.has(back(rank)); rank++) {
            this.renumber(back(rank), back(rank - 1))
        }
    }

    /**
     * A card that left a pile the view hides ( a hand, a library ) for a place it shows : the engine
     * numbers it there, but the pile's back, numbered by its place, is the card's Card already. It
     * becomes that copy, so the card moves to where it lands, instead of a new one appearing there.
     * The event tells from which pile, the backs the view no longer has which one vanished
     */
    private leftHiddenPile(event: EventOf<'card_moves'>, placements: Map<Copy, Placement>) {
        if (!PILE_ZONES.includes(event.from.zone)) {
            return
        }
        const copy = event.card.copy
        // A card the narration drew is the one the engine moved : it has the copy, wherever it is
        const drawn = this.narration.drawnFrom(event.from.seat, event.from.zone)
        if (copy == null || this.cards.has(copy) || !placements.has(copy)) {
            return
        }
        if (drawn) {
            const key = this.cards.copyOf(drawn.oid)
            if (key !== undefined) {
                this.renumber(key, copy)
            }
            return
        }
        const back = this.pileBack(event.from.seat, event.from.zone, placements)
        if (back === undefined) {
            return
        }
        // A crypt card does not become a library card, nor the other way round
        const card = this.card(back)
        if (card?.isCrypt != (event.card.crypt ?? false)) {
            return
        }
        this.renumber(back, copy)
    }

    /**
     * A card an event moves, as the event comes : its identity bound if it left a hidden pile, then,
     * on the last move of the step for its copy, made if the table lacks it and brought where the
     * view has it. Left to the pass after the events when the view does not show it ( a hidden
     * pile ), or shows it on a card not in place yet
     */
    moved(event: EventOf<'card_moves'>) {
        this.leftHiddenPile(event, this.incoming)
        const copy = event.card.copy
        const placement = copy == null ? undefined : this.incoming.get(copy)
        if (copy == null || !placement || this.lastMoves.get(copy) !== event) {
            return
        }
        if (placement.host !== undefined) {
            const host = this.card(placement.host)
            const hostAt = this.incoming.get(placement.host)
            if (!host || !hostAt || host.region.oid != hostAt.region.oid) {
                return
            }
        }
        if (!this.cards.has(copy)) {
            this.create(copy, placement)
        }
        this.learnCopy(copy, placement)
        this.moveCopy(copy, placement, this.remounted)
    }

    // The back of a seat's hidden pile that the card leaving it was : one the view no longer has.
    // A pile that kept its size ( a card discarded, another drawn ) lost none of its backs : they
    // are all alike, so it is the one with the highest place, and the card entering the pile gets
    // a new Card at that place
    private pileBack(seat: number, zone: Zone, placements: Map<Copy, Placement>) {
        let last: { copy: Copy; rank: number } | undefined
        for (const copy of this.cards.keys()) {
            const back = backOf(copy)
            if (back?.seat != seat || back.zone != zone) {
                continue
            }
            if (!placements.has(copy)) {
                return copy
            }
            if (!last || back.rank > last.rank) {
                last = { copy, rank: back.rank }
            }
        }
        return last?.copy
    }

    private renumber(from: Copy, to: Copy) {
        const oid = this.cards.get(from)
        if (oid === undefined) {
            return
        }
        this.cards.delete(from)
        this.cards.set(to, oid)
        const spot = this.spots.get(from)
        this.spots.delete(from)
        if (spot !== undefined) {
            this.spots.set(to, spot)
        }
    }

    // A copy the view doesn't show anymore : its card left the game
    // ( an ousted player's cards, a shuffled stack re-identified )
    private removeGone(placements: Map<Copy, Placement>) {
        for (const [copy, oid] of this.cards) {
            if (placements.has(copy)) {
                continue
            }
            const card = this.gameState.cards[oid]
            if (card) {
                card.region.remove(card)
                // Kept as a stale card ( with what was known of it ) : the history refers to it
                this.gameState.staleCards[oid] = card
                delete this.gameState.cards[oid]
            }
            this.cards.delete(copy)
        }
    }

    private create(copy: Copy, placement: Placement) {
        const oid = generateCardOid()
        const { card, player, region } = placement

        // The identity must be known before the card is created, to init its attributes
        if (card.id !== null) {
            this.know(oid, card.id.toString())
        }
        this.gameState.cards[oid] =
            card.crypt ?
                new CryptCard(this.gameState.gameId, oid, player.oid)
            :   new LibraryCard(this.gameState.gameId, oid, player.oid)
        // Read it back through the game state, to stay reactive
        const created = this.gameState.cards[oid]
        region.append(created)
        this.cards.set(copy, oid)

        if (region.is.play) {
            const { x, y } = this.position(created, placement)
            created.x = x
            created.y = y
            created.blood = placement.blood
            created.greenCounter = placement.greenCounter
            created.markers = [...(placement.markers ?? [])]
            created.isLocked = placement.isLocked
            created.isFlipped = placement.isFlipped
        }
    }

    /**
     * A card the viewer knows, revealed to it : SC shows a card in a place it hides ( a library
     * searched, another's hand a card reveals ) only revealed, its back else
     */
    private know(oid: CardOid, krcgId: string) {
        this.gameState.knownCards[oid] = krcgId
        const viewer = this.viewerPlayer()
        if (viewer) {
            this.gameState.revelations[oid] = { all: false, [viewer.oid]: true }
        }
    }

    private forget(oid: CardOid) {
        if (oid in this.gameState.knownCards) {
            delete this.gameState.knownCards[oid]
        }
        if (oid in this.gameState.revelations) {
            delete this.gameState.revelations[oid]
        }
    }

    // A card the viewer now knows ( a card played, drawn, revealed ), or knows no more
    private learn(placements: Map<Copy, Placement>) {
        for (const [copy, placement] of placements) {
            this.learnCopy(copy, placement)
        }
    }

    private learnCopy(copy: Copy, placement: Placement) {
        const card = this.card(copy)
        if (!card) {
            return
        }
        const krcgId = placement.card.id?.toString()
        if (card.krcgId == krcgId) {
            return
        }
        if (krcgId === undefined) {
            this.forget(card.oid)
        } else {
            this.know(card.oid, krcgId)
            card.initMinionAttrs()
        }
    }

    // The viewer's hand, which the user arranges
    private handOf(seat: number | undefined): AnyCardRegion | undefined {
        return seat === undefined ? undefined : this.player(seat).hand
    }

    // `arranged` : the viewer's hand before the step, as the user left it
    private order(arranged: CardOid[]) {
        const hand = this.handOf(this.viewer)
        for (const { region, copies } of this.stacks) {
            let oids = copies
                .map(copy => this.cards.get(copy))
                .filter((oid): oid is CardOid => oid !== undefined)
            if (region.oid == hand?.oid) {
                oids = keepArrangement(arranged, oids)
            }
            if (oids.join() != region.cardsOid.join()) {
                region.cardsOid = oids
            }
        }
    }

    /**
     * What a player would do by hand : through mutations
     */

    private move(placements: Map<Copy, Placement>) {
        // Hosts first, so the cards on them land relative to where they are
        const ordered = [...placements].sort(
            ([, a], [, b]) => Number(a.host !== undefined) - Number(b.host !== undefined),
        )
        // Those of the cards the events moved are in already
        const hosts = this.remounted
        this.remounted = new Set()
        for (const [copy, placement] of ordered) {
            this.moveCopy(copy, placement, hosts)
        }
        for (const copy of [...this.spots.keys()]) {
            if (!placements.has(copy)) {
                this.spots.delete(copy)
            }
        }
        if (hosts.size) {
            const attached = new Map<CardOid, CardOid[]>()
            for (const [copy, placement] of placements) {
                const host = this.card(placement.host)
                const card = this.card(copy)
                const onHost = placement.spot == Spot.Attached || placement.spot == Spot.Stored
                if (onHost && host && card && hosts.has(host.oid)) {
                    const list = attached.get(host.oid) ?? []
                    list.push(card.oid)
                    attached.set(host.oid, list)
                }
            }
            void nextTick(() => {
                const gameBus = useGameBusStore()
                for (const hostOid of hosts) {
                    const cards = (attached.get(hostOid) ?? [])
                        .map(oid => this.gameState.cards[oid])
                        .filter((card): card is Card => card !== undefined && card.region.is.play)
                        .sort((a, b) => a.y - b.y)
                    for (const card of cards) {
                        gameBus.cardsInGame[card.oid]?.bringToTop()
                    }
                    gameBus.cardsInGame[hostOid]?.bringToTop()
                }
            })
        }
    }

    // A card brought to where the view has it, when its region or its place changed. `hosts` gets
    // the cards a stack moved whole is remounted on
    private moveCopy(copy: Copy, placement: Placement, hosts: Set<CardOid>) {
        const spot = `${placement.spot}:${placement.host ?? ''}`
        const before = this.spots.get(copy)
        this.spots.set(copy, spot)
        const card = this.card(copy)
        if (!card) {
            return
        }
        const to = placement.region
        const host = this.card(placement.host)
        // Just created ( placed already ) or moved below
        // A stack moved whole ( its bearer to torpor and back ) is remounted : put in order again
        if (
            (placement.spot == Spot.Attached || placement.spot == Spot.Stored) &&
            host &&
            (before != spot || card.region.oid != to.oid)
        ) {
            hosts.add(host.oid)
        }
        if (card.region.oid == to.oid) {
            // Same region : moved only when its spot changed, the user may arrange the rest
            if (!to.is.play || before === undefined || before == spot) {
                return
            }
            this.diff.project(
                gameMutations.moveCard.createMutation(placement.player, {
                    card,
                    ...this.position(card, placement),
                }),
                this.silent.has(copy),
            )
        } else {
            const movement = to.is.play ? this.position(card, placement) : { position: 0 }
            const byMinion = this.card(this.playedBy.get(copy))
            this.diff.project(
                gameMutations.moveCardToRegion.createMutation(placement.player, {
                    card,
                    fromCardRegion: card.region,
                    toCardRegion: to,
                    byMinion: byMinion?.isMinion() ? byMinion : undefined,
                    disciplines: byMinion?.isMinion() ? this.playedWith : undefined,
                    ...movement,
                }),
                this.silent.has(copy),
            )
        }
    }

    /**
     * Where the user put their cards
     */

    // The user dropped a card in play ( played it, brought it out ) at these coordinates. The engine
    // takes one card for all those alike in a hand ( the first ), not always the one dragged : any
    // of them may be the one it moves
    drop(card: Card, x: number, y: number) {
        for (const alike of this.alike(card)) {
            this.drops.set(alike.oid, { x, y })
        }
    }

    // A card dropped in play, whose choice ( which minion plays it, its level... ) is not made yet :
    // it stays where it was dropped, as if played. Only the table shows it : nothing is logged
    // or sent, and the card is put back in the hand before any step of the engine is applied
    // ( see unpreview ). It is the copy the engine moves that is shown, not always the one dragged :
    // returned, as what the choice is shown from
    preview(card: Card, to: AnyCardRegion, x: number, y: number): Card | undefined {
        const viewer = this.viewerPlayer()
        const shown = this.alike(card)[0]
        if (!viewer || !shown.region.is.hand || this.previews.has(shown.oid)) {
            return undefined
        }
        this.previews.set(shown.oid, shown.region.cardsOid.indexOf(shown.oid))
        gameMutations.moveCardToRegion
            .createMutation(viewer, {
                card: shown,
                fromCardRegion: shown.region,
                toCardRegion: to,
                x,
                y,
            })
            .apply()
        return shown
    }

    // The cards shown by preview go back to their place in the hand
    unpreview() {
        const viewer = this.viewerPlayer()
        const hand = viewer?.hand
        for (const [oid, position] of this.previews) {
            const card = this.gameState.cards[oid]
            if (card && viewer && hand && card.region.oid != hand.oid) {
                gameMutations.moveCardToRegion
                    .createMutation(viewer, {
                        card,
                        fromCardRegion: card.region,
                        toCardRegion: hand,
                        position,
                    })
                    .apply()
            }
        }
        this.previews.clear()
    }

    // The choice about a card dropped is given up : it is back in the hand, its drop forgotten
    cancelPreviews() {
        this.unpreview()
        this.forgetDrops()
    }

    // A decision is asked : the drops whose move did not come are forgotten ( a choice narrowed then
    // given up ). A card being played, in limbo, keeps its own until it lands
    forgetDrops() {
        for (const oid of [...this.drops.keys()]) {
            const copy = this.cards.copyOf(oid)
            if (copy === undefined || !this.spots.get(copy)?.startsWith(`${Spot.Limbo}:`)) {
                this.drops.delete(oid)
            }
        }
    }

    // Where each card in play is, and the order of the hand, to put them back after a page refresh
    // ( the engine does not know )
    layout(): EngineLayout {
        const positions = [...this.cards].flatMap(([copy, oid]): EnginePosition[] => {
            const card = this.gameState.cards[oid]
            return card?.region.is.play ? [[copy, card.region.name, card.x, card.y]] : []
        })
        const hand = (this.handOf(this.viewer)?.cardsOid ?? []).flatMap(oid => {
            const copy = this.cards.copyOf(oid)
            return copy === undefined ? [] : [copy]
        })
        return { positions, hand }
    }

    // The cards in play back where they were, those still in the region they were saved in, and the
    // hand in the order it was left
    restoreLayout(saved: EngineLayout) {
        for (const [copy, region, x, y] of saved.positions) {
            const card = this.card(copy)
            if (card?.region.is.play && card.region.name == region) {
                card.x = x
                card.y = y
            }
        }
        const hand = this.handOf(this.viewer)
        if (hand) {
            const arranged = saved.hand.flatMap(copy => this.cards.get(copy) ?? [])
            const oids = keepArrangement(arranged, hand.cardsOid)
            if (oids.join() != hand.cardsOid.join()) {
                hand.cardsOid = oids
            }
        }
    }

    // Where a card arriving in a play region lands : where the user dropped it, if it is put in
    // play on its own ( not on a card, not sent to torpor ), else by the layout
    private position(card: Card, placement: Placement): { x: number; y: number } {
        const drop = this.drops.get(card.oid)
        if (drop) {
            // Limbo is a stop on the way : the drop is kept for where the card ends
            if (placement.spot != Spot.Limbo) {
                this.drops.delete(card.oid)
            }
            if (DROPPED_SPOTS.includes(placement.spot)) {
                return drop
            }
        }
        const layout: Layout = { card: copy => this.card(copy), placements: this.incoming }
        return placementPosition(layout, card, placement)
    }
}
