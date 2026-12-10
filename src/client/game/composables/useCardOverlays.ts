import { computed, ComputedRef, Ref } from 'vue'
import {
    CARD_IN_PLAY_BASE_SCALE,
    CARD_WIDTH,
    COUNTER_HOVER_OFFSET_MULTIPLIER,
    COUNTER_OUTLINE_THICKNESS,
    COUNTER_RADIUS,
    OVERLAY_BUTTON_EDGE_GAP,
    OVERLAY_BUTTON_SIZE,
} from '@/shared/const/game.ts'
import { Card } from '@/shared/model/Card.ts'
import { Point2D } from '@/shared/types/model.ts'
import { rotateAroundPivot } from '@/shared/state/freeTableLayout.ts'
import { CardAttrs } from '@/client/game/types.ts'

export const ASH_HEAP_BUTTON_SIZE = OVERLAY_BUTTON_SIZE * 0.8
export const INFLUENCE_BUTTON_TEXT_STYLE = { fontSize: '12px' }
// Influence and Retro share one row along the card edge, in two halves : Retro on the left,
// Influence on the right. Influence keeps its half when there's no blood to retro, so it
// doesn't jump.
export const INFLUENCE_ROW_WIDTH = CARD_WIDTH * CARD_IN_PLAY_BASE_SCALE * 0.95
const INFLUENCE_ROW_GAP = 0
export const INFLUENCE_BUTTON_WIDTH = (INFLUENCE_ROW_WIDTH - INFLUENCE_ROW_GAP) / 2
export const INFLUENCE_BUTTON_HEIGHT = 30

/**
 * Positions of the overlays of a card in play ( counters, buttons, markers ).
 *
 * They are computed in the card's own unrotated frame ( corners of the axis-aligned bounding
 * box ). In Free Table mode, the card image is spun in place around its center via the
 * owner-facing rotation, so those points need the same rotation applied around that center to
 * stay glued to their corner.
 */
export function useCardOverlays(
    cardRef: Ref<Card>,
    cardAttrs: ComputedRef<CardAttrs>,
    displaySize: ComputedRef<{ width: number; height: number }>,
    scale: ComputedRef<number>,
    ownerFacingRotation: ComputedRef<number>,
    // The blood counter moves aside to make room for the hovered change blood buttons
    showBloodButtons: ComputedRef<boolean>,
) {
    function rotateAroundCardCenter(point: Point2D): Point2D {
        return rotateAroundPivot(
            point,
            { x: cardAttrs.value.x, y: cardAttrs.value.y },
            ownerFacingRotation.value,
        )
    }

    const overlays = computed(() => {
        const card = cardRef.value
        const { width, height } = displaySize.value
        const counterRadius = (COUNTER_RADIUS + COUNTER_OUTLINE_THICKNESS) * scale.value
        const overOffset =
            showBloodButtons.value ? counterRadius * COUNTER_HOVER_OFFSET_MULTIPLIER + 3 : 0
        const baseBloodX = card.x - counterRadius - overOffset
        const changeBloodOffset =
            (COUNTER_RADIUS + COUNTER_OUTLINE_THICKNESS + 1) *
            COUNTER_HOVER_OFFSET_MULTIPLIER *
            scale.value
        // Distance from the card edges to the ash heap button center : the button sits in the corner
        const ashHeapInset = (ASH_HEAP_BUTTON_SIZE / 2 + OVERLAY_BUTTON_EDGE_GAP) * scale.value
        // From the card edge center to the influence ( right ) and retro ( left ) button centers
        const halfRowOffset = ((INFLUENCE_BUTTON_WIDTH + INFLUENCE_ROW_GAP) / 2) * scale.value
        // Distance from the card edge to the influence row center : the row sits on the edge.
        // The Move To Ready button, same height, sits at the same distance above the card.
        const influenceInset = (INFLUENCE_BUTTON_HEIGHT / 2 + OVERLAY_BUTTON_EDGE_GAP) * scale.value

        let bloodX,
            bloodY,
            greenCounterY,
            orangeCounterX,
            orangeCounterY,
            purpleCounterX,
            purpleCounterY,
            ashHeapX,
            ashHeapY,
            influenceX,
            influenceY,
            bottomEdgeY

        // Unlocked card
        if (!card.isLocked) {
            purpleCounterX = card.x + width / 2
            purpleCounterY = card.y + height - counterRadius
            bloodX = baseBloodX + width
            bloodY = card.y + counterRadius
            greenCounterY = card.y + height - counterRadius
            orangeCounterX = card.x + width - counterRadius
            orangeCounterY = card.y + height - counterRadius
            ashHeapX = card.x + width - ashHeapInset
            ashHeapY = card.y + height - ashHeapInset
            influenceX = card.x + width / 2
            influenceY = card.y + height - influenceInset
            bottomEdgeY = cardAttrs.value.y + height / 2
        }
        // Locked card
        else {
            purpleCounterX = card.x + counterRadius
            purpleCounterY = card.y + width / 2
            bloodX = baseBloodX + height
            bloodY = card.y + width - counterRadius
            greenCounterY = card.y + counterRadius
            orangeCounterX = card.x + counterRadius
            orangeCounterY = card.y + width - counterRadius
            ashHeapX = card.x + ashHeapInset
            ashHeapY = card.y + width - ashHeapInset
            influenceX = card.x + height / 2
            influenceY = card.y + influenceInset
            bottomEdgeY = cardAttrs.value.y + width / 2
        }

        return {
            blood: rotateAroundCardCenter({ x: bloodX, y: bloodY }),
            greenCounters: rotateAroundCardCenter({ x: card.x + counterRadius, y: greenCounterY }),
            orangeCounters: rotateAroundCardCenter({ x: orangeCounterX, y: orangeCounterY }),
            purpleCounters: rotateAroundCardCenter({ x: purpleCounterX, y: purpleCounterY }),
            burnBlood: rotateAroundCardCenter({ x: bloodX - changeBloodOffset, y: bloodY }),
            gainBlood: rotateAroundCardCenter({ x: bloodX + changeBloodOffset, y: bloodY }),
            ashHeap: rotateAroundCardCenter({ x: ashHeapX, y: ashHeapY }),
            influence: rotateAroundCardCenter({ x: influenceX + halfRowOffset, y: influenceY }),
            retro: rotateAroundCardCenter({ x: influenceX - halfRowOffset, y: influenceY }),
            moveToReady: rotateAroundCardCenter({
                x: cardAttrs.value.x,
                y: card.y - influenceInset,
            }),
            // Not rotated : CardMarkersGO rotates each marker of its column
            markers: { x: cardAttrs.value.x, y: bottomEdgeY },
        }
    })

    return { overlays }
}
