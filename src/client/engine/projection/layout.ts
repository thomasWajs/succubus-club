/**
 * Where a card arriving in a play region lands. Cards already there are left where they are :
 * the user may arrange them.
 */

import { Card, LibraryCard } from '@/shared/model/Card.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { Snap } from '@/shared/utils.ts'
import {
    CARD_HEIGHT,
    CARD_WIDTH,
    GRID_SIZE,
    OVERLAP_SLIDE,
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
import { Placement, Spot } from '@/client/engine/projection/placements.ts'
import type { Copy } from '@/client/engine/types.ts'
import Phaser from 'phaser'

// Where new cards land in the ready region, in three rows : the cards in play on no minion
// on the top one ( below the player's bar and its pool ), the minions on the bottom one,
// the middle one for more of both ( the minions from the left, the others from the
// right ). The cards being played in the middle. Every spot is on the grid, the one the cards
// dropped by the user snap to.
const ROW_MARGIN = GRID_SIZE
const UNLOCKED_SQUEEZE = 2 * GRID_SIZE
const LIMBO_ROW_Y = 10 * GRID_SIZE
const CARD_SPACING_X = 9 * GRID_SIZE
// A card of a pile of stored cards lies one name strip ( the card image's top 60 / 500 ) below
// the one before, rounded up to the grid
const TITLE_RATIO = 60 / CARD_HEIGHT

enum Row {
    Top,
    Middle,
    Bottom,
}

// What the layout reads of the table : the cards by their copy, and where each copy is
export type Layout = {
    card(copy: Copy | null | undefined): Card | undefined
    placements: Map<Copy, Placement>
}

type Point = { x: number; y: number }

export function placementPosition(layout: Layout, card: Card, placement: Placement): Point {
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
        case Spot.Attached:
        case Spot.Stored: {
            const host = layout.card(placement.host)
            const hostAt = layout.placements.get(placement.host ?? -1)
            if (placement.spot == Spot.Stored && (hostAt?.host !== undefined || hostAt?.minion)) {
                return storedPilePosition(layout, card, placement)
            }
            if (host && host.region.oid == region.oid) {
                return stackPosition(layout, card, placement, host)
            }
            return rowPosition(card, region, [Row.Top, Row.Middle], true)
        }
        case Spot.Minion:
            return rowPosition(card, region, [Row.Bottom, Row.Middle], false)
        case Spot.Limbo:
            // A master mostly stays in play where the others go : it waits there, so that it
            // does not cross the region to get there once played
            if (card instanceof LibraryCard && card.isType.master) {
                return rowPosition(card, region, [Row.Top, Row.Middle], true)
            }
            return findFreePlayPosition(region, card, 24 * GRID_SIZE, LIMBO_ROW_Y)
        default:
            return rowPosition(card, region, [Row.Top, Row.Middle], true)
    }
}

// The cards on a host go up and to the right, as SC slides a card dropped exactly on another :
// the first level of the diagonal no card sits on ( those the user moved elsewhere don't count ).
// Their name strips show, each level being above the one before
function stackPosition(layout: Layout, card: Card, placement: Placement, host: Card): Point {
    const scale = getCardScale(RegionCategory.Table, host.region)
    // The diagonal stays in the play area, then climbs straight up
    const maxX = Math.max(host.x, Snap.floor(PLAY_AREA_WIDTH - CARD_WIDTH * scale, GRID_SIZE))
    const taken = [...layout.placements]
        .filter(([, other]) => other.host == placement.host && other.spot != Spot.Stored)
        .flatMap(([copy]) => layout.card(copy) ?? [])
        .filter(other => other.oid != card.oid && other.region.oid == host.region.oid)
    for (let level = 1; ; level++) {
        const at = {
            x: Math.min(host.x + level * OVERLAP_SLIDE, maxX),
            y: host.y - level * OVERLAP_SLIDE,
        }
        if (!taken.some(other => other.x == at.x && other.y == at.y)) {
            return at
        }
    }
}

// The cards stored on a minion ( Hukros ) or on a card on one ( Shilmulo Tarot's ) : a pile of
// their own on the top row, never in the minion's stack where its cards would hide them. Each
// goes one name strip below the newest before it ( the engine lists them top last ), so it
// ends in front : restoreStack raises a stack's cards by y. Past the middle row a new pile
// starts
function storedPilePosition(layout: Layout, card: Card, placement: Placement): Point {
    const { region, player } = placement
    const scale = getCardScale(RegionCategory.Table, region)
    const newest = [...layout.placements]
        .filter(([, other]) => other.spot == Spot.Stored && other.host == placement.host)
        .filter(([, other]) => other.rank < placement.rank)
        .sort(([, a], [, b]) => b.rank - a.rank)
        .flatMap(([copy]) => layout.card(copy) ?? [])
        .find(other => other.region.oid == region.oid)
    const y = newest ? newest.y + Snap.ceil(CARD_HEIGHT * scale * TITLE_RATIO, GRID_SIZE) : Infinity
    if (newest && y <= rows(region, CARD_HEIGHT * scale)[Row.Middle]) {
        return { x: newest.x, y }
    }
    // In torpor, clear of the ready region's cards too : the torpor region is drawn over it
    const avoid = region.oid == player.ready.oid ? [] : player.ready.cards
    return rowPosition(card, region, [Row.Top, Row.Middle], false, avoid)
}

// The rows of a seat's ready region, for cards of its scale : under the player's bar, the last
// one ending at its separator, and halfway, all on the grid
function rows(region: AnyCardRegion, cardHeight: number): Record<Row, number> {
    const top = PLAYER_BAR_HEIGHT + ROW_MARGIN
    const separatorY = region.owner?.separators.horizontalY ?? TORPOR_ZONE_Y
    const bottom = Math.max(top, Snap.floor(separatorY - cardHeight, GRID_SIZE))
    return {
        [Row.Top]: top,
        [Row.Middle]: Snap.to((top + bottom) / 2, GRID_SIZE),
        [Row.Bottom]: bottom,
    }
}

// The first free slot of the rows, in order, from the left ( from the right on the middle row
// for the cards in play on no minion ). Past them, the nearest spot free enough.
function rowPosition(
    card: Card,
    region: AnyCardRegion,
    order: Row[],
    fromRight: boolean,
    avoid: Card[] = [],
): Point {
    const scale = getCardScale(RegionCategory.Table, region)
    const width = CARD_WIDTH * scale
    const area = width * CARD_HEIGHT * scale
    const ys = rows(region, CARD_HEIGHT * scale)
    // A slot holds the card locked ( turned from its top left corner, as wide as it is tall ). The
    // cards on no minion are seldom locked : they sit closer
    const height = CARD_HEIGHT * scale
    const step = Snap.ceil(height, GRID_SIZE) - (fromRight ? UNLOCKED_SQUEEZE : 0)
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
