/**
 * Where each copy is, and in which state, according to the engine's view of the table.
 *
 * Reading the view tells nothing of the cards of the game state : it only says what the table
 * looks like. The projection compares it to the game state and brings it there.
 */

import { Player } from '@/shared/model/Player.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { engineMinionMarkers } from '@/client/engine/labels.ts'
import type { Copy, EngineChip } from '@/client/engine/types.ts'
import { t } from '@/client/i18n/index.ts'
import type {
    Card as ViewCard,
    InPlayView,
    MinionView,
    TableView,
    Zone,
} from '@/client/engine/api.ts'

// A card as placed : always numbered ( a back gets the key of its place )
export type Seen = { copy: Copy; id: number | null; crypt: boolean }

export enum Spot {
    Stack, // an ordered region : hand, library, crypt, ash heap, removed
    Minion,
    Attached, // on a minion, or on a card in play
    Stored, // stored on a minion ( Hukros ) or on a card in play ( Fleshforge Chamber ), not attached
    InPlay,
    Limbo,
    Torpor,
    Uncontrolled,
    Aside, // out of play by the uncontrolled vampires, no slot : a research area, training
}

// The key of a card the view leaves unnumbered ( a back ) : of its seat, zone and place there
export type Back = { seat: number; zone: string; rank: number }

export function backCopy(seat: number, zone: Zone, rank: number): Copy {
    return `back:${seat}/${zone}/${rank}`
}

// The seat, zone and place a back is the key of, when it is one
export function backOf(copy: Copy): Back | null {
    if (typeof copy != 'string' || !copy.startsWith('back:')) {
        return null
    }
    const [seat, zone, rank] = copy.slice('back:'.length).split('/')
    return { seat: Number(seat), zone, rank: Number(rank) }
}

// The zones of the piles whose cards the view may hide
export const PILE_ZONES: readonly Zone[] = [
    'crypt',
    'library',
    'hand',
    'ash_heap',
    'removed',
    'research',
]

// Where a copy is, and in which state, according to the view
export type Placement = {
    card: Seen
    player: Player
    region: AnyCardRegion
    spot: Spot
    host?: Copy // copy of the card it is on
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
}

// The cards of a region, in the order the view shows them
export type Stack = { region: AnyCardRegion; copies: Copy[] }

// The view, read
export type ReadView = {
    placements: Map<Copy, Placement>
    stacks: Stack[]
    // The viewer's seat
    viewer: number | undefined
}

// A placement with nothing on it and no mark : what differs is in `more`
function place(
    card: Seen,
    player: Player,
    region: AnyCardRegion,
    spot: Spot,
    rank: number,
    more: Partial<Placement> = {},
): Placement {
    return {
        card,
        player,
        region,
        spot,
        rank,
        blood: 0,
        greenCounter: 0,
        isLocked: false,
        isFlipped: false,
        ...more,
    }
}

function vandalChip(n: number): EngineChip {
    return { kind: 'vandal', n, name: t('engine.vandalCounters', { count: n }) }
}

/**
 * Read the view : where is each copy. `player` finds a Methuselah by its seat.
 */
export function readView(view: TableView, player: (seat: number) => Player): ReadView {
    const placements = new Map<Copy, Placement>()
    const stacks: Stack[] = []
    // A card the view leaves unnumbered gets the key of its place ( `where` ) : it keeps it as long
    // as it stays there, whatever happens elsewhere
    const seen = (c: ViewCard, where: Copy): Seen => ({
        copy: c.copy ?? where,
        id: c.id ?? null,
        crypt: c.crypt ?? false,
    })

    for (const seat of view.seats) {
        const owner = player(seat.seat)
        const at = (where: string) => `${seat.seat}/${where}`
        const pile = (zone: Zone, cards: ViewCard[]) =>
            cards.map((c, i) => seen(c, backCopy(seat.seat, zone, i)))

        const stack = (region: AnyCardRegion, cards: Seen[]) => {
            stacks.push({ region, copies: cards.map(c => c.copy) })
            cards.forEach((card, rank) =>
                placements.set(card.copy, place(card, owner, region, Spot.Stack, rank)),
            )
        }
        // The engine lists a stack top last ; here the top is first
        stack(owner.crypt, pile('crypt', seat.crypt).reverse())
        stack(owner.library, pile('library', seat.library).reverse())
        stack(owner.hand, pile('hand', seat.hand))
        stack(owner.ashHeap, pile('ash_heap', seat.ash_heap).reverse())
        stack(owner.removed, pile('removed', seat.removed).reverse())

        seat.uncontrolled.forEach((slot, rank) => {
            const card = seen(slot.card, backCopy(seat.seat, 'uncontrolled', rank))
            placements.set(
                card.copy,
                place(card, owner, owner.uncontrolled, Spot.Uncontrolled, rank, {
                    blood: slot.counters,
                }),
            )
            ;(slot.cards ?? [])
                .map((c, attachedRank) => seen(c, at(`uncontrolled/${rank}/${attachedRank}`)))
                .forEach((attached, attachedRank) =>
                    placements.set(
                        attached.copy,
                        place(attached, owner, owner.uncontrolled, Spot.Attached, attachedRank, {
                            host: card.copy,
                        }),
                    ),
                )
        })
        const aside = (cards: Seen[], label: string, counters: (rank: number) => number) =>
            cards.forEach((card, rank) =>
                placements.set(
                    card.copy,
                    place(card, owner, owner.uncontrolled, Spot.Aside, rank, {
                        greenCounter: counters(rank),
                        markers: [label],
                    }),
                ),
            )
        aside(pile('research', seat.research ?? []), 'Research', () => 0)
        const training = seat.training ?? []
        aside(
            training.map((entry, rank) => seen(entry.card, at(`training/${rank}`))),
            'Training',
            rank => training[rank].counters ?? 0,
        )

        // Face down to the seats the view hides them from
        const stored = (cards: ViewCard[], region: AnyCardRegion, host: Copy) =>
            cards
                .map((c, storedRank) => seen(c, at(`stored/${host}/${storedRank}`)))
                .forEach((card, storedRank) =>
                    placements.set(
                        card.copy,
                        place(card, owner, region, Spot.Stored, storedRank, {
                            host,
                            isFlipped: card.id === null,
                        }),
                    ),
                )

        const inPlay = (
            inPlayCard: InPlayView,
            region: AnyCardRegion,
            rank: number,
            host?: Copy,
        ) => {
            const it = seen(inPlayCard.card, at(`inPlay/${host ?? ''}/${rank}`))
            placements.set(
                it.copy,
                place(it, owner, region, host === undefined ? Spot.InPlay : Spot.Attached, rank, {
                    host,
                    greenCounter: inPlayCard.counters ?? 0,
                    // Its vandal counters ( Dominique ), apart from its own : a chip
                    chips: inPlayCard.vandal ? [vandalChip(inPlayCard.vandal)] : undefined,
                    isLocked: inPlayCard.locked,
                    isFlipped: inPlayCard.contested ?? false,
                }),
            )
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
                placements.set(
                    card.copy,
                    place(card, owner, region, spot, rank, {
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
                    }),
                )
                minion.cards.forEach((inPlayCard, attachedRank) =>
                    inPlay(inPlayCard, region, attachedRank, card.copy),
                )
                stored(minion.stored ?? [], region, card.copy)
            })
        minions(seat.ready, owner.ready, Spot.Minion)
        minions(seat.torpor, owner.torpor, Spot.Torpor)
        // An incapacitated Imbued : in the torpor strip, after the torpor, tagged.
        // The region, not its life, says it : it may gain life there.
        minions(seat.incapacitated ?? [], owner.torpor, Spot.Torpor, {
            after: seat.torpor.length,
            label: 'Incapacitated',
        })

        seat.in_play.forEach((inPlayCard, rank) => inPlay(inPlayCard, owner.ready, rank))

        pile('limbo', seat.limbo).forEach((card, rank) =>
            placements.set(card.copy, place(card, owner, owner.ready, Spot.Limbo, rank)),
        )
    }

    return { placements, stacks, viewer: view.viewer ?? undefined }
}
