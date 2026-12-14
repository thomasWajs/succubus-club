/**
 * What the central box and the referendum panel tell of the engine's view : the combat under way,
 * and what the referendum is about.
 */

import { Card } from '@/shared/model/Card.ts'
import { engineClanName, engineStrikeName } from '@/client/engine/labels.ts'
import type { EngineCombat, TableLookup } from '@/client/engine/types.ts'
import { t } from '@/client/i18n/index.ts'
import type { TableView } from '@/client/engine/api.ts'

// The combat under way as the central box tells it, seen from a seat : who fights, and what
// each side strikes with
export function combatText(
    view: TableView,
    seat: number,
    lookup: Pick<TableLookup, 'card'>,
): EngineCombat | null {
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
        lookup.card(copy)?.displayName ??
        all.find(minion => minion.card.copy == copy)?.name ??
        t('engine.combat.unknownMinion')
    const own = (copy: number) => mine.some(minion => minion.card.copy == copy)
    const [acting, opposing] = view.combat.minions
    return {
        minions: [name(acting), name(opposing)],
        involved: own(acting) || own(opposing),
        round: view.combat.round,
        range: view.combat.range ?? null,
        sides: view.combat.sides.map(side => ({
            name: name(side.minion),
            card: lookup.card(side.minion),
            own: own(side.minion),
            strike: side.strike ? (side.strike.text ?? engineStrikeName(side.strike)) : undefined,
            second: side.second != null ? name(side.second) : undefined,
            secondCard: side.second != null ? lookup.card(side.second) : undefined,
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
 * What the referendum is about, for its panel : the card calling it,
 * and the terms chosen so far ( Methuselahs, minions, a clan, cards,
 * points ).
 */
export function referendumTerms(view: TableView, lookup: TableLookup): string[] {
    const referendum = view.referendum
    if (!referendum) {
        return []
    }
    const lines: string[] = []
    const card = referendumCard(view, lookup)
    const calling = lookup.card(referendum.calling)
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
    const seat = (s: number) => lookup.player(s).name
    const chosen = terms.seats ?? []
    if (chosen.length > 0) {
        lines.push(
            t('engine.terms.methuselahs', {
                count: chosen.length,
                names: chosen.map(seat).join(', '),
            }),
        )
    }
    const named = (terms.cards ?? []).map(c => lookup.card(c))
    const minions = named.filter(c => c?.isMinion()).map(c => c?.displayName ?? '?')
    if (minions.length > 0) {
        lines.push(t('engine.terms.minions', { count: minions.length, names: minions.join(', ') }))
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
            `${a.to.kind == 'seat' ? seat(a.to.seat) : (lookup.card(a.to.copy)?.displayName ?? '?')} ${a.points}`,
    )
    if (points.length > 0) {
        lines.push(t('engine.terms.points', { points: points.join(', ') }))
    }
    return lines
}

// The card calling the referendum : the action card played, or the card in play granting it
export function referendumCard(
    view: TableView,
    lookup: Pick<TableLookup, 'card'>,
): Card | undefined {
    const action = view.action
    return lookup.card(action?.card?.copy) ?? lookup.card(action?.source)
}
