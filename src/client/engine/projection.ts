/**
 * Projection of the rules engine's table ( the server's TableView ) onto the game state.
 *
 * The engine is the authority : after each of its messages, the game state is
 * brought to what the view shows. What a player would do by hand goes through
 * the usual GameMutations ( moves, counters, locks, pool, the Edge, turn and
 * phase ), so the log and the animations tell what happened. The bookkeeping
 * a player never does ( creating the cards, learning or forgetting their
 * identity, the order of a stack ) is written directly, like a resync.
 *
 * The engine identifies each physical card by a `copy` number, stable across
 * views : each copy maps to one Card. A card the view leaves unnumbered ( a
 * back ) is given a number of its seat, zone and place, stable while it stays
 * there.
 */

import { GameState } from '@/shared/state/gameState.ts'
import { Player } from '@/shared/model/Player.ts'
import { Card, CryptCard, LibraryCard, Minion } from '@/shared/model/Card.ts'
import { AnyCardRegion, CardOid, PlayerOid } from '@/shared/types/model.ts'
import { AnyGameMutation, gameMutations } from '@/shared/state/gameMutations.ts'
import { applyMutation } from '@/client/state/gameMutations.ts'
import { generateCardOid } from '@/shared/state/ids.ts'
import { TurnPhase, TurnSequence } from '@/shared/const/model.ts'
import {
    CARD_HEIGHT,
    CARD_WIDTH,
    GRID_SIZE,
    PLAY_AREA_WIDTH,
    PLAYER_BAR_HEIGHT,
    TORPOR_ZONE_Y,
} from '@/shared/const/game.ts'
import {
    findFreePlayPosition,
    getCardRectangle,
    getCardRectangleAt,
    getCardScale,
} from '@/client/game/utils.ts'
import { RegionCategory } from '@/client/game/types.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { createReferendumState } from '@/shared/state/gameplay/referendumState.ts'
import {
    BlockingDecision,
    MinionAction,
    MinionActionType,
    NO_BLOCK,
    VoteCount,
    VoteSide,
} from '@/shared/types/state.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import * as logging from '@/client/logging.ts'
import {
    engineClanName,
    engineMinionMarkers,
    engineModeAsDisciplineUses,
    engineStrikeName,
} from '@/client/engine/labels.ts'
import type { EngineChip, EngineCombat, EngineRoles } from '@/client/engine/types.ts'
import { t } from '@/client/i18n/index.ts'
import { nextTick } from 'vue'
import Phaser from 'phaser'
import type {
    ActionView,
    Card as ViewCard,
    Event,
    InPlayView,
    MinionView,
    OptionView,
    Phase,
    SlotRef,
    TableView,
    Target,
    Zone,
} from '@/client/engine/api.ts'

// Where new cards land in the ready region, in three rows : the cards in play on no minion
// on the top one ( below the player's bar and its pool ), the minions on the bottom one,
// the middle one for more of both ( the minions from the left, the others from the
// right ). The cards being played in the middle.
const ROW_MARGIN = GRID_SIZE / 2
const COLUMN_GAP = 4
const LIMBO_ROW_Y = 10 * GRID_SIZE
const CARD_SPACING_X = 9 * GRID_SIZE
// A card on another rises above it, its name strip ( the card image's top 60 / 500 ) showing
const TITLE_RATIO = 60 / CARD_HEIGHT

enum Row {
    Top,
    Middle,
    Bottom,
}

const PHASES: Record<Phase, TurnPhase | null> = {
    unlock: TurnPhase.Unlock,
    master: TurnPhase.Master,
    minion: TurnPhase.Minion,
    influence: TurnPhase.Influence,
    discard: TurnPhase.Discard,
    over: null,
    unknown: null,
}

// A card as placed : always numbered ( a back gets a number of its place )
type Seen = { copy: number; id: number | null; crypt: boolean }

enum Spot {
    Stack, // an ordered region : hand, library, crypt, ash heap, removed
    Minion,
    Attached, // on a minion, or stored on a card in play
    InPlay,
    Limbo,
    Torpor,
    Uncontrolled,
    Aside, // out of play by the uncontrolled vampires, no slot : a research area, training
}

// The number of a card the view leaves unnumbered ( a back ) : of its seat, zone and place there
const UNCONTROLLED_ZONE = 6
function backCopy(seat: number, zone: number, rank: number): number {
    return -(1 + seat * 100_000 + zone * 10_000 + rank)
}

// The seat and the zone a back is the number of, when it is one
function backPlace(copy: number): { seat: number; zone: number } | null {
    const place = -copy - 1
    if (place < 0 || place >= 1_000_000) {
        return null
    }
    return { seat: Math.floor(place / 100_000), zone: Math.floor((place % 100_000) / 10_000) }
}

// The zones of the piles whose cards the view may hide, as numbered in `backCopy`
const PILE_ZONES: Partial<Record<Zone, number>> = {
    crypt: 0,
    library: 1,
    hand: 2,
    ash_heap: 3,
    removed: 4,
    research: 7,
}

// A transfer of the influence phase : the blood moved onto the card ( off it : a retro ), the pool
// its author pays for it
type EngineTransfer = { card: Card; amount: number; author: Player; placement: Placement }

// Where a copy is, and in which state, according to the view
type Placement = {
    card: Seen
    player: Player
    region: AnyCardRegion
    spot: Spot
    host?: number // copy of the card it is on
    rank: number // order among its siblings ( slot, attachment rank )
    blood: number
    greenCounter: number
    // A minion's other marks, as SC's markers ( short labels ) : a disease, a contested title, a
    // lasting effect without counters on it
    markers?: string[]
    // Its counted markers : hostage, nightmare and torture counters, a lasting effect's, vandal's
    chips?: EngineChip[]
    isLocked: boolean
    isFlipped: boolean
    // A minion : the view's ( its kind : a vampire, an ally, a created vampire, a token )
    minion?: MinionView
    // Stored on a card in play ( Fleshforge Chamber ) or on a minion ( Hukros ), not attached to it
    stored?: boolean
}

export class Projection {
    private cards = new Map<number, CardOid>()
    // The order of the stacks, as the view shows them
    private stacks: { region: AnyCardRegion; copies: number[] }[] = []
    // The viewer's seat
    private viewer: number | undefined
    // The numbers given to the cards the view leaves unnumbered outside the piles, by place : a
    // card keeps its number as long as it stays in its place, whatever happens elsewhere
    private hiddenCopies = new Map<string, number>()
    // Where each copy was in the previous view ( spot and host ) : a card that
    // changes spot without changing region is moved too ( played, then attached )
    private spots = new Map<number, string>()
    // Where each copy is in the last view
    private placements = new Map<number, Placement>()
    // The library cards made minions here ( a created vampire, a token ) : unmade once no more
    private madeMinions = new Set<number>()
    // SC's VP differed from the engine's once : told once, not at each view
    private victoryPointsWarned = false
    // The mutations SC's rules would have refused, told once each ( by name and reason )
    private refusalsReported = new Set<string>()
    // Bringing the table to the one the game was joined at : applied, not logged ( see begin )
    private beginning = false

    // playersOid : by engine seat. The players are always read through the
    // game state, to stay reactive.
    constructor(
        private gameState: GameState,
        private playersOid: PlayerOid[],
    ) {}

    // The card of a copy, if on the table
    card(copy: number | null | undefined): Card | undefined {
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
        for (const [copy, at] of this.placements) {
            const there =
                ref.from != null ?
                    at.stored && at.host == ref.from
                :   at.spot == Spot.Stack &&
                    at.region.is.hand &&
                    at.player.oid == this.viewerPlayer()?.oid
            if (there && at.card.id == ref.id) {
                return this.card(copy)
            }
        }
        return undefined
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
        switch (option.kind) {
            case 'take_action':
                return { ...roles, minion: roles.actor, actor: undefined }
            case 'choose_minion':
                return { ...roles, minion: undefined, target: roles.minion }
            case 'choose_card':
                return { ...roles, target: roles.card }
            case 'transfer':
            case 'withdraw':
            case 'influence_out':
            case 'merge':
            case 'allocate_to_card':
            case 'slot':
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
    private uncontrolled(slot: SlotRef): Card | undefined {
        const player = this.player(slot.seat)
        for (const [copy, at] of this.placements) {
            if (
                at.spot == Spot.Uncontrolled &&
                at.player.oid == player.oid &&
                at.rank == slot.slot
            ) {
                return this.card(copy)
            }
        }
        return undefined
    }

    /**
     * The cards alike to this one, itself included : the copies of the same
     * card in the same hand, or stored on the same card. The engine offers one
     * choice for them all, about the first copy ( any of them is the same ).
     */
    alike(card: Card): Card[] {
        const copy = this.copyOf(card)
        const placement = copy === undefined ? undefined : this.placements.get(copy)
        const id = placement?.card.id
        if (!placement || id === null || id === undefined) {
            return [card]
        }
        const inHand = placement.spot == Spot.Stack && placement.region.is.hand
        if (!inHand && !placement.stored) {
            return [card]
        }
        const alike: Card[] = []
        for (const [other, at] of this.placements) {
            if (
                at.card.id == id &&
                at.region.oid == placement.region.oid &&
                at.spot == placement.spot &&
                !!at.stored == !!placement.stored &&
                at.host == placement.host
            ) {
                const otherCard = this.card(other)
                if (otherCard) {
                    alike.push(otherCard)
                }
            }
        }
        return alike.length > 0 ? alike : [card]
    }

    private copyOf(card: Card): number | undefined {
        for (const [copy, oid] of this.cards) {
            if (oid == card.oid) {
                return copy
            }
        }
        return undefined
    }

    player(seat: number): Player {
        return this.gameState.players[this.playersOid[seat]]
    }

    // The combat under way as the central box tells it, seen from a seat : who fights, and what
    // each side strikes with
    combat(view: TableView, seat: number): EngineCombat | null {
        if (!view.combat) {
            return null
        }
        const minionsOf = (viewSeat: TableView['seats'][number]) => [
            ...viewSeat.ready,
            ...viewSeat.torpor,
            ...(viewSeat.incapacitated ?? []),
        ]
        const all = view.seats.flatMap(minionsOf)
        const mine = view.seats.filter(viewSeat => viewSeat.seat == seat).flatMap(minionsOf)
        const name = (copy: number) =>
            this.card(copy)?.displayName ??
            all.find(minion => minion.card.copy == copy)?.name ??
            t('engine.combat.unknownMinion')
        const own = (copy: number) => mine.some(minion => minion.card.copy == copy)
        const [acting, opposing] = view.combat.minions
        return {
            minions: [name(acting), name(opposing)],
            involved: own(acting) || own(opposing),
            round: view.combat.round,
            range: view.combat.range ?? 'close',
            sides: view.combat.sides.map(side => ({
                name: name(side.minion),
                own: own(side.minion),
                strike:
                    side.strike ? (side.strike.text ?? engineStrikeName(side.strike)) : undefined,
                second: side.second != null ? name(side.second) : undefined,
                secondStrike:
                    side.second_strike ?
                        (side.second_strike.text ?? engineStrikeName(side.second_strike))
                    :   undefined,
                maneuvers: side.maneuvers,
                presses: side.presses,
            })),
        }
    }

    /**
     * The table after a step : the events told with it ( a decision's effects, or the run before a
     * decision ), and the choice it was, when it's a decision. A turn begun among those events comes
     * first : what the new turn did ( unlocks, draws ) is logged in it
     */
    apply(view: TableView, before: Event[] = [], choice?: OptionView) {
        const turn = before.findLast(event => event.kind == 'turn')
        if (turn?.kind == 'turn') {
            this.changeTurn(turn.turn, turn.active)
        }

        const placements = this.read(view)
        this.placements = placements
        if (choice?.kind == 'influence_out' && choice.slot) {
            this.influenceOut(choice.slot, view)
        }
        this.leftHiddenPile(before, placements)

        this.removeGone(placements)
        for (const [copy, placement] of placements) {
            if (!this.cards.has(copy)) {
                this.create(copy, placement)
            }
        }
        this.learn(placements)
        this.move(placements)
        this.order()
        // A transfer comes last, as SC's influence : the view tells its blood and its pool apart
        const transfer = choice ? this.transfer(choice, placements) : undefined
        if (transfer) {
            transfer.placement.blood -= transfer.amount
        }
        this.setProperties(placements)
        this.setMinions(placements)
        useEngineStore().limbo = [...placements]
            .filter(([, placement]) => placement.spot == Spot.Limbo)
            .flatMap(([copy]) => this.card(copy)?.oid ?? [])
        useEngineStore().chips = Object.fromEntries(
            [...placements].flatMap(([copy, placement]) => {
                const oid = this.card(copy)?.oid
                return oid && placement.chips?.length ? [[oid, placement.chips]] : []
            }),
        )
        this.setSeats(view, transfer)
        this.setTurn(view)
        if (transfer) {
            const { card, amount, author, placement } = transfer
            this.project(gameMutations.influence.createMutation(author, { card, amount }))
            placement.blood += amount
            this.setProperties(placements)
            this.setSeats(view)
        }
        this.setAction(view)
        this.setReferendum(view)
    }

    /**
     * The table the game was joined at, before any step : the deal of a new game, the table as it
     * stands for a game taken back. What led to it is not told, so it is brought there without a log
     * line ( pools, turn, phase, Edge ) ; every step after it is logged from it
     */
    begin(view: TableView) {
        this.beginning = true
        try {
            this.apply(view)
        } finally {
            this.beginning = false
        }
    }

    // The Methuselah who has the impulse : the one the engine asks now
    setImpulse(seat: number) {
        if (this.gameState.action) {
            this.gameState.action.impulsePlayer = this.player(seat)
        }
    }

    // The number of a card the view leaves unnumbered, outside the piles : given once for its place
    private hiddenCopy(place: string): number {
        let copy = this.hiddenCopies.get(place)
        if (copy === undefined) {
            copy = -1_000_000 - (this.hiddenCopies.size + 1)
            this.hiddenCopies.set(place, copy)
        }
        return copy
    }

    /**
     * Read the view : where is each copy
     */

    private read(view: TableView): Map<number, Placement> {
        const placements = new Map<number, Placement>()
        this.stacks = []
        this.viewer = view.viewer ?? undefined
        // A card the view leaves unnumbered : a number of its place, a pile's by seat, zone and
        // rank, else one kept for the place ( `where` )
        const seen = (c: ViewCard, where: number | string): Seen => ({
            copy: c.copy ?? (typeof where == 'number' ? where : this.hiddenCopy(where)),
            id: c.id ?? null,
            crypt: c.crypt ?? false,
        })

        for (const seat of view.seats) {
            const player = this.player(seat.seat)
            const at = (where: string) => `${seat.seat}/${where}`
            const back = (zone: number, i: number) => backCopy(seat.seat, zone, i)
            const pile = (zone: number, cards: ViewCard[]) =>
                cards.map((c, i) => seen(c, back(zone, i)))

            const stack = (region: AnyCardRegion, cards: Seen[]) => {
                this.stacks.push({ region, copies: cards.map(c => c.copy) })
                cards.forEach((card, rank) =>
                    placements.set(card.copy, {
                        card,
                        player,
                        region,
                        spot: Spot.Stack,
                        rank,
                        blood: 0,
                        greenCounter: 0,
                        isLocked: false,
                        isFlipped: false,
                    }),
                )
            }
            // The engine lists a stack top last ; here the top is first
            stack(player.crypt, pile(0, seat.crypt).reverse())
            stack(player.library, pile(1, seat.library).reverse())
            stack(player.hand, pile(2, seat.hand))
            stack(player.ashHeap, pile(3, seat.ash_heap).reverse())
            stack(player.removed, pile(4, seat.removed).reverse())

            seat.uncontrolled.forEach((slot, rank) => {
                const card = seen(slot.card, back(UNCONTROLLED_ZONE, rank))
                placements.set(card.copy, {
                    card,
                    player,
                    region: player.uncontrolled,
                    spot: Spot.Uncontrolled,
                    rank,
                    blood: slot.counters,
                    greenCounter: 0,
                    isLocked: false,
                    isFlipped: false,
                })
                ;(slot.cards ?? [])
                    .map((c, attachedRank) => seen(c, at(`uncontrolled/${rank}/${attachedRank}`)))
                    .forEach((attached, attachedRank) =>
                        placements.set(attached.copy, {
                            card: attached,
                            player,
                            region: player.uncontrolled,
                            spot: Spot.Attached,
                            host: card.copy,
                            rank: attachedRank,
                            blood: 0,
                            greenCounter: 0,
                            isLocked: false,
                            isFlipped: false,
                        }),
                    )
            })
            const aside = (cards: Seen[], label: string, counters: (rank: number) => number) =>
                cards.forEach((card, rank) =>
                    placements.set(card.copy, {
                        card,
                        player,
                        region: player.uncontrolled,
                        spot: Spot.Aside,
                        rank,
                        blood: 0,
                        greenCounter: counters(rank),
                        markers: [label],
                        isLocked: false,
                        isFlipped: false,
                    }),
                )
            aside(pile(7, seat.research ?? []), 'Research', () => 0)
            const training = seat.training ?? []
            aside(
                training.map((entry, rank) => seen(entry.card, at(`training/${rank}`))),
                'Training',
                rank => training[rank].counters ?? 0,
            )

            // Face down to the seats the view hides them from
            const stored = (cards: ViewCard[], region: AnyCardRegion, host: number) =>
                cards
                    .map((c, storedRank) => seen(c, at(`stored/${host}/${storedRank}`)))
                    .forEach((card, storedRank) =>
                        placements.set(card.copy, {
                            card,
                            player,
                            region,
                            spot: Spot.Attached,
                            host,
                            rank: storedRank,
                            blood: 0,
                            greenCounter: 0,
                            isLocked: false,
                            isFlipped: card.id === null,
                            stored: true,
                        }),
                    )

            const inPlay = (
                inPlayCard: InPlayView,
                region: AnyCardRegion,
                rank: number,
                host?: number,
            ) => {
                const it = seen(inPlayCard.card, at(`inPlay/${host ?? ''}/${rank}`))
                placements.set(it.copy, {
                    card: it,
                    player,
                    region,
                    spot: host === undefined ? Spot.InPlay : Spot.Attached,
                    host,
                    rank,
                    blood: 0,
                    greenCounter: inPlayCard.counters ?? 0,
                    // Its vandal counters ( Dominique ), apart from its own : a chip
                    chips: inPlayCard.vandal ? [vandalChip(inPlayCard.vandal)] : undefined,
                    isLocked: inPlayCard.locked,
                    isFlipped: inPlayCard.contested ?? false,
                })
                stored(inPlayCard.stored ?? [], region, it.copy)
            }

            const minions = (
                list: MinionView[],
                region: AnyCardRegion,
                spot: Spot,
                { after = 0, label }: { after?: number; label?: string } = {},
            ) =>
                list.forEach((minion, index) => {
                    const rank = after + index
                    const card = seen(minion.card, at(`minion/${spot}/${rank}`))
                    const markers = minion.markers ?? []
                    const { chips, labels } = engineMinionMarkers(markers)
                    placements.set(card.copy, {
                        card,
                        player,
                        region,
                        spot,
                        rank,
                        blood: minion.blood,
                        // Its corruption counters, all Methuselahs', as SC's green counter
                        greenCounter: markers
                            .filter(k => k.kind == 'corruption')
                            .reduce((n, k) => n + (k.n ?? 1), 0),
                        markers: label ? [label, ...labels] : labels,
                        chips,
                        isLocked: minion.locked,
                        isFlipped: minion.contested ?? false,
                        minion,
                    })
                    minion.cards.forEach((inPlayCard, attachedRank) =>
                        inPlay(inPlayCard, region, attachedRank, card.copy),
                    )
                    stored(minion.stored ?? [], region, card.copy)
                })
            minions(seat.ready, player.ready, Spot.Minion)
            minions(seat.torpor, player.torpor, Spot.Torpor)
            // An incapacitated Imbued : in the torpor strip, after the torpor, tagged.
            // The region, not its life, says it : it may gain life there.
            minions(seat.incapacitated ?? [], player.torpor, Spot.Torpor, {
                after: seat.torpor.length,
                label: 'Incapacitated',
            })

            seat.in_play.forEach((inPlayCard, rank) => inPlay(inPlayCard, player.ready, rank))

            pile(5, seat.limbo).forEach((card, rank) =>
                placements.set(card.copy, {
                    card,
                    player,
                    region: player.ready,
                    spot: Spot.Limbo,
                    rank,
                    blood: 0,
                    greenCounter: 0,
                    isLocked: false,
                    isFlipped: false,
                }),
            )
        }

        return placements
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
        const back = (rank: number) => backCopy(slot.seat, UNCONTROLLED_ZONE, rank)
        if (fresh.length != 1 || !this.cards.has(back(slot.slot))) {
            return
        }
        this.renumber(back(slot.slot), fresh[0])
        for (let rank = slot.slot + 1; this.cards.has(back(rank)); rank++) {
            this.renumber(back(rank), back(rank - 1))
        }
    }

    /**
     * Cards that left a pile the view hides ( a hand, a library ) for a place it shows : the engine
     * numbers them there, but the pile's back, numbered by its place, is the card's Card already.
     * It becomes that copy, so the card moves to where it lands, instead of a new one appearing
     * there. The events tell from which pile, the backs the view no longer has which one vanished
     */
    private leftHiddenPile(events: Event[], placements: Map<number, Placement>) {
        for (const event of events) {
            const zone = event.kind == 'card_moves' ? PILE_ZONES[event.from.zone] : undefined
            if (event.kind != 'card_moves' || zone === undefined) {
                continue
            }
            const copy = event.card.copy
            if (copy == null || this.cards.has(copy) || !placements.has(copy)) {
                continue
            }
            const back = this.pileBack(event.from.seat, zone, placements)
            if (back === undefined) {
                continue
            }
            // A crypt card does not become a library card, nor the other way round
            const card = this.card(back)
            if (card?.isCrypt != (event.card.crypt ?? false)) {
                continue
            }
            this.renumber(back, copy)
        }
    }

    // The back of a seat's hidden pile that the card leaving it was : one the view no longer has.
    // A pile that kept its size ( a card discarded, another drawn ) lost none of its backs : they
    // are all alike, so it is the one with the highest place, and the card entering the pile gets
    // a new Card at that place
    private pileBack(seat: number, zone: number, placements: Map<number, Placement>) {
        let last: number | undefined
        for (const copy of this.cards.keys()) {
            const place = backPlace(copy)
            if (place?.seat != seat || place.zone != zone) {
                continue
            }
            if (!placements.has(copy)) {
                return copy
            }
            // Backs are numbered down from -1 : the lowest copy has the highest place
            if (last === undefined || copy < last) {
                last = copy
            }
        }
        return last
    }

    private renumber(from: number, to: number) {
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
    private removeGone(placements: Map<number, Placement>) {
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

    private create(copy: number, placement: Placement) {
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
    private learn(placements: Map<number, Placement>) {
        for (const [copy, placement] of placements) {
            const card = this.card(copy)
            if (!card) {
                continue
            }
            const krcgId = placement.card.id?.toString()
            if (card.krcgId == krcgId) {
                continue
            }
            if (krcgId === undefined) {
                this.forget(card.oid)
            } else {
                this.know(card.oid, krcgId)
                card.initMinionAttrs()
            }
        }
    }

    private order() {
        for (const { region, copies } of this.stacks) {
            const oids = copies
                .map(copy => this.cards.get(copy))
                .filter((oid): oid is CardOid => oid !== undefined)
            if (oids.join() != region.cardsOid.join()) {
                region.cardsOid = oids
            }
        }
    }

    /**
     * What a player would do by hand : through mutations
     */

    // The engine is the authority : its changes are applied as they come, whatever SC's rules
    // say about a user's gesture. A change SC would have refused is reported, once, to tell
    // a gap in SC's rules from a gap in the engine.
    private project(mutation: AnyGameMutation) {
        const validity = mutation.canApply()
        if (!validity.isValid) {
            const refusal = `${mutation.name} : ${validity.reason}`
            if (!this.refusalsReported.has(refusal)) {
                this.refusalsReported.add(refusal)
                logging.captureMessage(`Engine game : SC would refuse ${refusal}`)
            }
        }
        if (this.beginning) {
            mutation.apply()
        } else {
            applyMutation(mutation)
        }
    }

    private move(placements: Map<number, Placement>) {
        // Hosts first, so the cards on them land relative to where they are
        const ordered = [...placements].sort(
            ([, a], [, b]) => Number(a.host !== undefined) - Number(b.host !== undefined),
        )
        const hosts = new Set<CardOid>()
        for (const [copy, placement] of ordered) {
            const spot = `${placement.spot}:${placement.host ?? ''}`
            const before = this.spots.get(copy)
            this.spots.set(copy, spot)
            const card = this.card(copy)
            if (!card) {
                continue
            }
            const to = placement.region
            const host = this.card(placement.host)
            // Just created ( placed already ) or moved below
            // A stack moved whole ( its bearer to torpor and back ) is remounted : put in order again
            if (
                placement.spot == Spot.Attached &&
                host &&
                (before != spot || card.region.oid != to.oid)
            ) {
                hosts.add(host.oid)
            }
            if (card.region.oid == to.oid) {
                // Same region : moved only when its spot changed, the user may arrange the rest
                if (!to.is.play || before === undefined || before == spot) {
                    continue
                }
                this.project(
                    gameMutations.moveCard.createMutation(placement.player, {
                        card,
                        ...this.position(card, placement),
                    }),
                )
            } else {
                const movement = to.is.play ? this.position(card, placement) : { position: 0 }
                this.project(
                    gameMutations.moveCardToRegion.createMutation(placement.player, {
                        card,
                        fromCardRegion: card.region,
                        toCardRegion: to,
                        ...movement,
                    }),
                )
            }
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
                if (placement.spot == Spot.Attached && host && card && hosts.has(host.oid)) {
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

    // Where a card arriving in a play region lands. Cards already there are
    // left where they are : the user may arrange them.
    private position(card: Card, placement: Placement): { x: number; y: number } {
        const { region, player, rank } = placement
        const start = GRID_SIZE + rank * CARD_SPACING_X

        switch (placement.spot) {
            case Spot.Uncontrolled:
            case Spot.Aside: {
                // The first slot no card covers : those already there stay
                // where they are, so once one left, the rank alone placed a
                // newcomer past the row, behind the panel ( Family Gathering )
                const others = region.cards.filter(c => c.oid != card.oid).map(getCardRectangle)
                for (let slot = 0; ; slot++) {
                    const x = player.separators.verticalX + 8 * GRID_SIZE * slot
                    const rect = getCardRectangleAt(region, x, TORPOR_ZONE_Y)
                    if (!others.some(o => Phaser.Geom.Intersects.RectangleToRectangle(rect, o))) {
                        return { x, y: TORPOR_ZONE_Y }
                    }
                }
            }
            case Spot.Torpor:
                return { x: start, y: TORPOR_ZONE_Y }
            case Spot.Attached: {
                const host = this.card(placement.host)
                const hostAt = this.placements.get(placement.host ?? -1)
                if (placement.stored && (hostAt?.host !== undefined || hostAt?.minion)) {
                    return this.storedPilePosition(card, placement)
                }
                if (host && host.region.oid == region.oid) {
                    return this.stackPosition(card, placement, host)
                }
                return rowPosition(card, region, [Row.Top, Row.Middle], true)
            }
            case Spot.Minion:
                return rowPosition(card, region, [Row.Bottom, Row.Middle], false)
            case Spot.Limbo:
                return findFreePlayPosition(region, card, 24 * GRID_SIZE, LIMBO_ROW_Y)
            default:
                return rowPosition(card, region, [Row.Top, Row.Middle], true)
        }
    }

    // One name strip above the highest card already on the host, the first nearest it
    private stackPosition(card: Card, placement: Placement, host: Card): { x: number; y: number } {
        const title = CARD_HEIGHT * getCardScale(RegionCategory.Table, host.region) * TITLE_RATIO
        const levels = [...this.placements]
            .filter(([, other]) => other.host == placement.host && !other.stored)
            .flatMap(([copy]) => this.card(copy) ?? [])
            .filter(other => other.oid != card.oid && other.region.oid == host.region.oid)
            // Those the user moved elsewhere don't count
            .filter(other => other.x == host.x && other.y < host.y)
            .map(other => other.y)
        return { x: host.x, y: Math.min(host.y, ...levels) - title }
    }

    // The cards stored on a minion ( Hukros ) or on a card on one ( Shilmulo Tarot's ) : a pile of
    // their own on the top row, never in the minion's stack where its cards would hide them. Each
    // goes one name strip below the newest before it ( the engine lists them top last ), so it
    // ends in front : restoreStack raises a stack's cards by y. Past the middle row a new pile
    // starts
    private storedPilePosition(card: Card, placement: Placement): { x: number; y: number } {
        const { region, player } = placement
        const scale = getCardScale(RegionCategory.Table, region)
        const newest = [...this.placements]
            .filter(([, other]) => other.stored && other.host == placement.host)
            .filter(([, other]) => other.rank < placement.rank)
            .sort(([, a], [, b]) => b.rank - a.rank)
            .flatMap(([copy]) => this.card(copy) ?? [])
            .find(other => other.region.oid == region.oid)
        const y = newest ? newest.y + CARD_HEIGHT * scale * TITLE_RATIO : Infinity
        if (newest && y <= rows(region, CARD_HEIGHT * scale)[Row.Middle]) {
            return { x: newest.x, y }
        }
        // In torpor, clear of the ready region's cards too : the torpor region is drawn over it
        const avoid = region.oid == player.ready.oid ? [] : player.ready.cards
        return rowPosition(card, region, [Row.Top, Row.Middle], false, avoid)
    }

    /**
     * A transfer of the influence phase, which is SC's influence ( or retro ) : blood and pool at
     * once, rather than the two changes the view tells
     */
    private transfer(
        choice: OptionView,
        placements: Map<number, Placement>,
    ): EngineTransfer | undefined {
        // The engine's `withdraw` is the retro ( blood back to the pool ), not a withdrawal from
        // the game ( `withdraw_from_game` )
        if (choice.kind != 'transfer' && choice.kind != 'withdraw') {
            return undefined
        }
        const card = this.roles(choice).card
        const copy = card ? this.copyOf(card) : undefined
        const placement = copy === undefined ? undefined : placements.get(copy)
        if (!card || !placement) {
            return undefined
        }
        const amount = placement.blood - card.blood
        if (amount == 0 || amount > 0 != (choice.kind == 'transfer')) {
            return undefined
        }
        return { card, amount, author: placement.player, placement }
    }

    private setProperties(placements: Map<number, Placement>) {
        for (const [copy, placement] of placements) {
            const card = this.card(copy)
            if (!card || !card.isIn.play) {
                continue
            }
            const author = placement.player
            if (card.blood != placement.blood) {
                this.project(
                    gameMutations.changeBlood.createMutation(author, {
                        card,
                        amount: placement.blood - card.blood,
                    }),
                )
            }
            if (card.greenCounter != placement.greenCounter) {
                this.project(
                    gameMutations.changeCounter.createMutation(author, {
                        card,
                        color: 'green',
                        amount: placement.greenCounter - card.greenCounter,
                    }),
                )
            }
            const markers = placement.markers ?? []
            for (const marker of card.markers.filter(marker => !markers.includes(marker))) {
                this.project(
                    gameMutations.changeMarker.createMutation(author, {
                        card,
                        marker,
                        operation: 'Remove',
                    }),
                )
            }
            for (const marker of markers.filter(marker => !card.hasMarker(marker))) {
                this.project(
                    gameMutations.changeMarker.createMutation(author, {
                        card,
                        marker,
                        operation: 'Add',
                    }),
                )
            }
            if (card.isLocked != placement.isLocked) {
                this.project(
                    gameMutations.setLock.createMutation(author, {
                        card,
                        newValue: placement.isLocked,
                    }),
                )
            }
            if (card.isFlipped != placement.isFlipped) {
                this.project(
                    gameMutations.setFlip.createMutation(author, {
                        card,
                        newValue: placement.isFlipped,
                    }),
                )
            }
        }
    }

    /**
     * A library card in play as a minion is one for SC too ( its menus, its
     * blood ) : a vampire created by a card ( Childe of the Revolution ), an
     * ally, a token. Unmade once it is no longer one ( burned, to the ash heap ).
     */
    private setMinions(placements: Map<number, Placement>) {
        for (const [copy, placement] of placements) {
            const card = this.card(copy)
            const minion = placement.minion
            if (!(card instanceof LibraryCard)) {
                continue
            }
            const author = placement.player
            if (minion && minion.kind != 'vampire') {
                if (minion.kind == 'created' && !card.isVampire()) {
                    this.project(gameMutations.becomeVampire.createMutation(author, { card }))
                } else if (!card.isMinion()) {
                    this.project(gameMutations.becomeMinion.createMutation(author, { card }))
                }
                // Printed on the card that made it : known with the card, like its identity
                if (minion.capacity != null && card.isMinion()) {
                    card.minionAttrs.capacity = minion.capacity
                }
                this.madeMinions.add(copy)
            } else if (this.madeMinions.delete(copy)) {
                // An ally is a minion anywhere for SC ( see LibraryCard.initMinionAttrs )
                if (card.isVampire() || !card.isType.ally) {
                    this.project(
                        gameMutations.becomeVampireInverse.createMutation(author, { card }),
                    )
                    card.initMinionAttrs()
                }
            }
        }
        for (const copy of [...this.madeMinions]) {
            if (!placements.has(copy)) {
                this.madeMinions.delete(copy)
            }
        }
    }

    // Without the transfer to come, if any : its pool not paid yet, nor its standing
    private setSeats(view: TableView, transfer?: EngineTransfer) {
        // The view only has the pools after the move : the losses first, so that an oust is
        // logged before the 6 pool its predator gets
        const changes = view.seats
            .map(seat => {
                const player = this.player(seat.seat)
                const unpaid = transfer?.author.oid == player.oid ? transfer.amount : 0
                return { player, amount: Math.max(0, seat.pool) + unpaid - player.pool }
            })
            .filter(change => change.amount != 0)
            .sort((a, b) => a.amount - b.amount)
        for (const { player, amount } of changes) {
            this.project(gameMutations.changePool.createMutation(player, { player, amount }))
        }

        const edge = view.seats.find(seat => seat.edge)
        const edgeController = edge ? this.player(edge.seat) : undefined
        if (this.gameState.theEdgeControllerOid != edgeController?.oid) {
            this.project(
                gameMutations.changeTheEdgeControl.createMutation(
                    edgeController ?? this.player(view.active),
                    { theEdgeController: edgeController },
                ),
            )
        }

        if (transfer) {
            return
        }
        // The pool changes oust as the engine does ( Player.changePool ) : out of the game with
        // pool left is a withdrawal ( or its undo ). SC's rules give the VP the engine gives
        for (const seat of view.seats) {
            const player = this.player(seat.seat)
            if (player.isOusted != seat.ousted) {
                this.project(
                    gameMutations.withdraw.createMutation(player, {
                        player,
                        withdraws: seat.ousted,
                    }),
                )
            }
            const points = seat.vp_halves / 2
            if (player.victoryPoints == points) {
                continue
            }
            if (this.beginning) {
                // What the game gave before ( a referendum ) is not SC's rules' to guess
                player.victoryPoints = points
            } else if (!this.victoryPointsWarned) {
                this.victoryPointsWarned = true
                logging.captureMessage(
                    `Engine game : ${player.victoryPoints} VP for seat ${seat.seat}, the engine says ${points}`,
                )
            }
        }
    }

    // The time limit ends the game : half a VP for each player still in it
    reachTimeLimit() {
        if (!this.gameState.isTimeLimitReached) {
            const author = this.gameState.activePlayer ?? this.gameState.orderedPlayers[0]
            this.project(gameMutations.timeLimit.createMutation(author, { reached: true }))
        }
    }

    private changeTurn(turn: number, activeSeat: number) {
        const active = this.player(activeSeat)
        if (this.gameState.turnNumber != turn) {
            this.project(gameMutations.goToTurn.createMutation(active, { index: turn }))
        }
        const activeIndex = this.gameState.competingPlayers.indexOf(active)
        if (activeIndex >= 0 && this.gameState.activePlayerIndex != activeIndex) {
            this.gameState.activePlayerIndex = activeIndex
        }
    }

    private setTurn(view: TableView) {
        this.changeTurn(view.turn, view.active)
        const phase = PHASES[view.phase]
        if (phase && this.gameState.turnPhase != phase) {
            this.project(
                gameMutations.goToTurnPhase.createMutation(this.player(view.active), {
                    index: TurnSequence.indexOf(phase),
                }),
            )
        }
    }

    /**
     * The action under way, as SC's action panel shows it ( ActionInfos ) :
     * written directly, for display. The engine plays it out : SC's own
     * action flow never runs.
     */
    private setAction(view: TableView) {
        const action = view.action
        useEngineStore().bleed = action?.bleed ?? null
        useEngineStore().transfers = view.transfers ?? null
        const acting = action ? this.card(action.acting) : undefined
        if (!action || !acting?.isMinion()) {
            this.gameState.action = null
            this.setTargetArrow(null)
            return
        }
        const minionAction = this.minionAction(action, acting, this.target(action.target))
        this.setTargetArrow(minionAction)
        const blocker = this.card(action.blocker)
        const decisions: BlockingDecision[] = (action.declined ?? []).map(seat => ({
            player: this.player(seat),
            block: NO_BLOCK,
        }))
        if (blocker?.isMinion()) {
            decisions.push({ player: blocker.controller, block: blocker })
        }
        const impulse = this.gameState.action?.impulsePlayer ?? acting.controller
        this.gameState.action = {
            minionAction,
            blockingDecisions: decisions,
            stealth: action.stealth,
            intercept: action.intercept ?? 0,
            bleed: action.bleed ?? 0,
            hunt: 0,
            impulsePlayer: impulse,
        }
    }

    /**
     * The arrow to the target of the action under way, as declaring it by hand draws it :
     * from the action card played from hand, else from the acting minion. The engine's
     * action is the only source of arrows : no target is declared by hand in an engine game.
     */
    private setTargetArrow(minionAction: MinionAction | null) {
        const target = minionAction?.target
        if (!minionAction || !target) {
            this.gameState.targetDeclarations = []
            return
        }
        const origin =
            minionAction.type == MinionActionType.ActionCardFromHand ?
                minionAction.card
            :   minionAction.actingMinion
        this.gameState.targetDeclarations = [{ originOid: origin.oid, targetOid: target.oid }]
    }

    private minionAction(
        action: ActionView,
        acting: Minion,
        target: Card | Player | undefined,
    ): MinionAction {
        const base = { actingMinion: acting, target } as const
        // An action card, on its way to play : played from hand, with its Disciplines and X
        const card = this.card(action.card?.copy)
        if (card) {
            const bled =
                action.kind == 'bleed' ? this.player(action.bleed_target ?? action.seat) : undefined
            return {
                ...base,
                target: bled ?? target,
                type: MinionActionType.ActionCardFromHand,
                card,
                usage: {
                    target: bled ?? target,
                    disciplines: engineModeAsDisciplineUses(action.mode),
                    x: action.x ?? undefined,
                },
            } as MinionAction
        }
        switch (action.kind) {
            case 'bleed':
                return {
                    ...base,
                    type: MinionActionType.Bleed,
                    target: this.player(action.bleed_target ?? action.seat),
                } as MinionAction
            case 'hunt':
                return { ...base, type: MinionActionType.Hunt } as MinionAction
            case 'leave_torpor':
                return { ...base, type: MinionActionType.LeaveTorpor } as MinionAction
            case 'rescue':
                return { ...base, type: MinionActionType.RescueFromTorpor } as MinionAction
            case 'diablerie':
                return { ...base, type: MinionActionType.Diablerize } as MinionAction
        }
        // Granted by a card in play, or by the minion itself
        return {
            ...base,
            type: MinionActionType.ActionInPlay,
            card: this.card(action.source) ?? acting,
        } as MinionAction
    }

    /**
     * What the referendum is about, for its panel : the card calling it,
     * and the terms chosen so far ( Methuselahs, minions, a clan, cards,
     * points ).
     */
    private referendumTerms(view: TableView): string[] {
        const referendum = view.referendum
        if (!referendum) {
            return []
        }
        const lines: string[] = []
        const card = this.referendumCard(view)
        const calling = this.card(referendum.calling)
        if (card || calling) {
            lines.push(
                [
                    card?.displayName,
                    calling && t('engine.terms.calledBy', { card: calling.displayName }),
                ]
                    .filter(Boolean)
                    .join(', '),
            )
        }
        const terms = referendum.terms
        const seat = (s: number) => this.player(s).name
        const chosen = terms.seats ?? []
        if (chosen.length > 0) {
            lines.push(
                t('engine.terms.methuselahs', {
                    count: chosen.length,
                    names: chosen.map(seat).join(', '),
                }),
            )
        }
        const named = (terms.cards ?? []).map(c => this.card(c))
        const minions = named.filter(c => c?.isMinion()).map(c => c?.displayName ?? '?')
        if (minions.length > 0) {
            lines.push(
                t('engine.terms.minions', { count: minions.length, names: minions.join(', ') }),
            )
        }
        if (terms.clan) {
            lines.push(t('engine.terms.clan', { clan: engineClanName(terms.clan) }))
        }
        const cards = named.filter(c => !c?.isMinion()).map(c => c?.displayName ?? '?')
        if (cards.length > 0) {
            lines.push(t('engine.terms.cards', { count: cards.length, names: cards.join(', ') }))
        }
        const points = (terms.allocated ?? []).map(
            a =>
                `${a.to.kind == 'seat' ? seat(a.to.seat) : (this.card(a.to.copy)?.displayName ?? '?')} ${a.points}`,
        )
        if (points.length > 0) {
            lines.push(t('engine.terms.points', { points: points.join(', ') }))
        }
        return lines
    }

    // The card calling the referendum : the action card played, or the card in play granting it
    private referendumCard(view: TableView): Card | undefined {
        const action = view.action
        return this.card(action?.card?.copy) ?? this.card(action?.source)
    }

    private setReferendum(view: TableView) {
        const referendum = view.referendum
        useEngineStore().terms = this.referendumTerms(view)
        // What passing does : the card's text
        useEngineStore().referendumText = referendum ? (this.referendumCard(view)?.text ?? '') : ''
        if (!referendum) {
            this.gameState.referendum = null
            return
        }
        const state = createReferendumState()
        const side = (favor: boolean) => (favor ? VoteSide.InFavour : VoteSide.Against)
        for (const vote of referendum.votes.filter(v => !v.canceled)) {
            const vampire = vote.source == 'vampire' ? this.card(vote.copy) : undefined
            if (vampire) {
                const cast = state.votes[vampire.oid]
                state.votes[vampire.oid] = {
                    side: side(vote.favor),
                    amount: (cast?.amount ?? 0) + vote.n,
                }
                continue
            }
            const player = this.player(vote.seat)
            const votes: VoteCount = state.playerVotes[player.oid] ?? {
                [VoteSide.InFavour]: 0,
                [VoteSide.Against]: 0,
            }
            votes[side(vote.favor)] += vote.n
            state.playerVotes[player.oid] = votes
        }
        this.gameState.referendum = state
    }
}

function vandalChip(n: number): EngineChip {
    return { kind: 'vandal', n, name: t('engine.vandalCounters', { count: n }) }
}

// The rows of a seat's ready region, for cards of its scale : under the player's bar,
// above its separator, and halfway
function rows(region: AnyCardRegion, cardHeight: number): Record<Row, number> {
    const top = PLAYER_BAR_HEIGHT + ROW_MARGIN
    const separatorY = region.owner?.separators.horizontalY ?? TORPOR_ZONE_Y
    const bottom = Math.max(top, separatorY - ROW_MARGIN - cardHeight)
    return { [Row.Top]: top, [Row.Middle]: (top + bottom) / 2, [Row.Bottom]: bottom }
}

// The first free slot of the rows, in order, from the left ( from the right on the middle row
// for the cards in play on no minion ). Past them, the nearest spot free enough.
function rowPosition(
    card: Card,
    region: AnyCardRegion,
    order: Row[],
    fromRight: boolean,
    avoid: Card[] = [],
): { x: number; y: number } {
    const scale = getCardScale(RegionCategory.Table, region)
    const width = CARD_WIDTH * scale
    const area = width * CARD_HEIGHT * scale
    const ys = rows(region, CARD_HEIGHT * scale)
    // A slot holds the card locked ( turned from its top left corner, as wide as it is tall )
    const height = CARD_HEIGHT * scale
    const step = Math.ceil(height) + COLUMN_GAP
    const slots = Math.max(1, Math.floor((PLAY_AREA_WIDTH - GRID_SIZE - height) / step) + 1)
    const others = [...region.cards.filter(c => c.oid != card.oid), ...avoid].map(getCardRectangle)
    for (const row of order) {
        for (let i = 0; i < slots; i++) {
            const slot = row == Row.Middle && fromRight ? slots - 1 - i : i
            const x = GRID_SIZE + slot * step
            const rect = getCardRectangleAt(region, x, ys[row])
            // Rows touch : a shared edge is no overlap
            const free = others.every(
                other =>
                    Phaser.Geom.Rectangle.Area(Phaser.Geom.Rectangle.Intersection(rect, other)) <
                    area / 100,
            )
            if (free) {
                return { x, y: ys[row] }
            }
        }
    }
    return findFreePlayPosition(region, card, GRID_SIZE, ys[order[0]])
}
