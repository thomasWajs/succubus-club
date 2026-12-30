import { computed, onBeforeUnmount, Ref, ref } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { Colors } from '@/client/colors.ts'
import { Card } from '@/shared/model/Card.ts'
import { useScene } from 'phavuer'
import { getScreenBounds } from '@/client/game/utils.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { CardHoverMode } from '@/client/gateway/db.ts'
import RectangleToRectangle = Phaser.Geom.Intersects.RectangleToRectangle

export type StackSelectionOptions = {
    // Camera rendering the stack ( the pinned UI camera in Free Table )
    camera?: Phaser.Cameras.Scene2D.Camera
    // World area in which the stack's cards are actually visible
    visibleBounds: Phaser.Geom.Rectangle
}

/**
 * param stack for cards displayed in the Wield Card Stack. While the stack
 * is open, the selection area only reaches its cards, not the ones on the table.
 */
export function useCardOutline(
    cardRef: Ref<Card>,
    image: Ref<GameObjects.Image | undefined>,
    withSelectionArea: boolean,
    stack?: StackSelectionOptions,
) {
    const scene = useScene()
    const gameBus = useGameBusStore()
    const gameState = useGameStateStore()
    const { cardHoverMode } = useUIFeatures()

    const isHovered = ref(false)

    const isUnderSelectionArea = () => {
        if (!withSelectionArea || !image.value) {
            return false
        }

        if (stack) {
            // Ignore cards scrolled out of the stack
            if (!RectangleToRectangle(image.value.getBounds(), stack.visibleBounds)) {
                return false
            }
        } else if (gameBus.wieldCardStack.show) {
            return false
        }

        // Free Table's selection rectangle is tracked in screen coordinates
        // ( see SelectionArea.vue ) - compare in that same space here, rather
        // than against the card's world bounds.
        if (gameState.isFreeTable) {
            if (!gameBus.selectionAreaScreenRect) {
                return false
            }
            return RectangleToRectangle(
                gameBus.selectionAreaScreenRect,
                getScreenBounds(image.value, stack?.camera ?? scene.cameras.main),
            )
        }

        if (!gameBus.selectionAreaRect) {
            return false
        }
        return RectangleToRectangle(gameBus.selectionAreaRect, image.value.getBounds())
    }

    function onPointerOver() {
        isHovered.value = true
        gameBus.hoveredCard = cardRef.value
        gameBus.setCloseUpCard(cardRef.value)
    }

    function onPointerOut() {
        isHovered.value = false
        gameBus.hoveredCard = null
        gameBus.assignPinnedCloseUpCard()
    }

    // Remove outline when the pointer is on an HTML overlay
    scene.input.on('gameout', () => {
        isHovered.value = false
        gameBus.hoveredCard = null
    })

    // Phaser emits no pointerout for a destroyed image
    onBeforeUnmount(() => {
        if (isHovered.value && gameBus.hoveredCard?.oid == cardRef.value.oid) {
            gameBus.hoveredCard = null
            gameBus.lostHoveredCard = cardRef.value.oid
        }
    })

    const isInCardGroupCandidate = computed(() => {
        return gameBus.cardGroupCandidate && gameBus.cardGroupCandidate.has(cardRef.value.oid)
    })
    const isActingMinionCandidate = computed(() => {
        return gameBus.dropMinionCandidate?.oid == cardRef.value.oid
    })
    const isContextMenuCard = computed(() => {
        return gameBus.contextMenu.show && gameBus.contextMenu.card?.oid == cardRef.value.oid
    })
    const isLogHovered = computed(() => gameBus.logHoveredCard === cardRef.value.oid)
    const isIndirectHovered = computed(() => {
        return gameBus.indirectHoveredCards.includes(cardRef.value.oid)
    })

    const getCardOutlineColor = computed(() => {
        const card = cardRef.value
        if (isActingMinionCandidate.value) {
            return Colors.ACTION_DECLARATION_OUTLINE.color
        } else if (isInCardGroupCandidate.value) {
            return Colors.CARD_GROUP_OUTLINE.color
        } else if (
            isHovered.value ||
            isContextMenuCard.value ||
            isLogHovered.value ||
            isUnderSelectionArea()
        ) {
            return Colors.CARD_OUTLINE_HOVER.color
        } else if (isIndirectHovered.value) {
            return Colors.CARD_OUTLINE_INDIRECT_HOVER.color
        } else if (gameBus.isCardSelected(card)) {
            return Colors.CARD_OUTLINE_SELECTED.color
        }
        return undefined
    })

    // A touch has no hover : the buttons then follow the selection
    const showOverlayButtons = computed(() => {
        // In touch mode, ignore the user preference
        if (gameBus.touchInput) {
            return gameBus.isCardSelected(cardRef.value)
        }
        // Hovering is for the keyboard shortcuts : no buttons
        if (cardHoverMode.value != CardHoverMode.Buttons) {
            return false
        }
        return isHovered.value
    })

    return {
        isHovered,
        showOverlayButtons,
        isUnderSelectionArea,
        onPointerOver,
        onPointerOut,
        getCardOutlineColor,
    }
}
