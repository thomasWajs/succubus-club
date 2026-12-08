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
 * back ) is given a number of its seat, zone and place, stable while it stays
 * there.
 */

import { GameState } from '@/shared/state/gameState.ts'
import { Player } from '@/shared/model/Player.ts'
import { Card, CryptCard, LibraryCard } from '@/shared/model/Card.ts'
import { CardOid, PlayerOid } from '@/shared/types/model.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { generateCardOid } from '@/shared/state/ids.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { TableDiff } from '@/client/engine/projection/diff.ts'
import { Layout, placementPosition } from '@/client/engine/projection/layout.ts'
import {
    backPlace,
    HiddenCopies,
    PILE_ZONES,
    Placement,
    readView,
    Spot,
    Stack,
    uncontrolledBack,
} from '@/client/engine/projection/placements.ts'
import { combatText } from '@/client/engine/projection/texts.ts'
import type { EngineCombat, EngineRoles } from '@/client/engine/types.ts'
import { optionNaming } from '@/client/engine/optionKinds.ts'
import { nextTick } from 'vue'
import type { Event, OptionView, SlotRef, TableView, Target } from '@/client/engine/api.ts'

export class Projection {
    private cards = new Map<number, CardOid>()
    // The order of the stacks, as the view shows them
    private stacks: Stack[] = []
    // The viewer's seat
    private viewer: number | undefined
    private hidden = new HiddenCopies()
    // Where each copy was in the previous view ( spot and host ) : a card that
    // changes spot without changing region is moved too ( played, then attached )
    private spots = new Map<number, string>()
    // Where each copy is in the last view
    private placements = new Map<number, Placement>()
    // What changes the game state, by the mutations a player would do
    private diff: TableDiff

    // playersOid : by engine seat. The players are always read through the
    // game state, to stay reactive.
    constructor(
        private gameState: GameState,
        private playersOid: PlayerOid[],
    ) {
        this.diff = new TableDiff(gameState, this)
    }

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
                    at.spot == Spot.Stored && at.host == ref.from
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
        if (!inHand && placement.spot != Spot.Stored) {
            return [card]
        }
        const alike: Card[] = []
        for (const [other, at] of this.placements) {
            if (
                at.card.id == id &&
                at.region.oid == placement.region.oid &&
                at.spot == placement.spot &&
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

    // The combat under way as the central box tells it, seen from a seat
    combat(view: TableView, seat: number): EngineCombat | null {
        return combatText(view, seat, this)
    }

    /**
     * The table after a step : the events told with it ( a decision's effects, or the run before a
     * decision ), and the choice it was, when it's a decision. A turn begun among those events comes
     * first : what the new turn did ( unlocks, draws ) is logged in it
     */
    apply(view: TableView, before: Event[] = [], choice?: OptionView) {
        const turn = before.findLast(event => event.kind == 'turn')
        if (turn?.kind == 'turn') {
            this.diff.changeTurn(turn.turn, turn.active)
        }

        const read = readView(view, seat => this.player(seat), this.hidden)
        const placements = read.placements
        this.stacks = read.stacks
        this.viewer = read.viewer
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
        // A transfer first of the changes of the cards and the pools : what it causes ( an oust,
        // then the pool its predator gets ) is told after it
        if (choice) {
            this.transfer(choice, placements)
        }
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
        const back = (rank: number) => uncontrolledBack(slot.seat, rank)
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
                (placement.spot == Spot.Attached || placement.spot == Spot.Stored) &&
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
                this.diff.project(
                    gameMutations.moveCard.createMutation(placement.player, {
                        card,
                        ...this.position(card, placement),
                    }),
                )
            } else {
                const movement = to.is.play ? this.position(card, placement) : { position: 0 }
                this.diff.project(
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

    // Where a card arriving in a play region lands
    private position(card: Card, placement: Placement): { x: number; y: number } {
        const layout: Layout = { card: copy => this.card(copy), placements: this.placements }
        return placementPosition(layout, card, placement)
    }

    /**
     * A transfer of the influence phase, which is SC's influence ( or retro ) : blood and pool at
     * once, rather than the two changes the view tells ( the log has one line, not a pair )
     */
    private transfer(choice: OptionView, placements: Map<number, Placement>) {
        // The engine's `withdraw` is the retro ( blood back to the pool ), not a withdrawal from
        // the game ( `withdraw_from_game` )
        if (choice.kind != 'transfer' && choice.kind != 'withdraw') {
            return
        }
        const card = this.roles(choice).card
        const copy = card ? this.copyOf(card) : undefined
        const placement = copy === undefined ? undefined : placements.get(copy)
        if (!card || !placement) {
            return
        }
        const amount = placement.blood - card.blood
        if (amount == 0 || amount > 0 != (choice.kind == 'transfer')) {
            return
        }
        this.diff.project(
            gameMutations.influence.createMutation(placement.player, { card, amount }),
        )
    }
}
