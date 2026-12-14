import { computed } from 'vue'
import Phaser from 'phaser'
import { display, layout } from '@/client/game/display.ts'
import { WorldAlignment } from '@/client/gateway/db.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import {
    WIELD_ACTIONS_WIDTH,
    WIELD_CARD_DISPLAY_WIDTH,
    WIELD_CARD_STACK_HEIGHT,
    WIELD_CARDS_OFFSET,
    WIELD_INDICATOR_WIDTH,
    WIELD_X,
    WIELD_Y,
    WORLD_WIDTH,
} from '@/shared/const/game.ts'

// Where the card at `index` of the row starts, in the row's own coordinates
export function wieldCardX(index: number): number {
    return WIELD_X + index * WIELD_CARD_DISPLAY_WIDTH + WIELD_CARDS_OFFSET + WIELD_INDICATOR_WIDTH
}

/**
 * Where the window of cards ( the library searched, the cards looked at ) is, and the room its
 * actions panel takes on its right
 */
export function useWieldLayout() {
    const gameBus = useGameBusStore()
    const gameState = useGameStateStore()
    const { worldAlignment } = useUIFeatures()

    // Free Table : this panel's "world" coordinates are raw screen pixels ( see
    // getFreeTableUICamera ), unlike standard mode's fixed-size WORLD_WIDTH world -
    // size it against the actual screen width instead.
    const width = (gameState.isFreeTable ? display.actualWidth : WORLD_WIDTH) - WIELD_X * 2
    const height = WIELD_CARD_STACK_HEIGHT

    const actionsWidth = WIELD_ACTIONS_WIDTH + 4
    const actionsHeight = WIELD_CARD_STACK_HEIGHT

    const cardsPanelWidth = width - actionsWidth
    const cardsPanelHeight = height

    const visibleBounds = new Phaser.Geom.Rectangle(
        WIELD_X,
        WIELD_Y,
        cardsPanelWidth,
        cardsPanelHeight,
    )

    // The actions panel is DOM, laid over the right of the window
    const actionsStyle = computed(() => {
        const rightBase = gameBus.focusMode ? 0 : layout.rightColumnWidth

        // Free Table : the Phaser card panel reserves actionsWidth raw
        // pixels ( no display.scale zoom, see getFreeTableUICamera ) for this DOM
        // panel on its right - match that exactly or cards show through the gap.
        if (gameState.isFreeTable) {
            return {
                width: `${actionsWidth}px`,
                height: `${actionsHeight}px`,
                top: '0px',
                right: `${rightBase}px`,
            }
        }

        let right, top
        if (worldAlignment.value == WorldAlignment.TopRight) {
            right = rightBase + display.horizontalPadding * display.scale
            top = 0
        } else {
            right = rightBase + display.horizontalSpaceAvailable / 2
            top = display.verticalSpaceAvailable / 2
        }

        return {
            width: `${actionsWidth}px`,
            height: `${actionsHeight}px`,
            top: `${top}px`,
            right: `${right}px`,
            transform: `scale(${display.scale})`,
        }
    })

    return {
        width,
        height,
        cardsPanelWidth,
        cardsPanelHeight,
        visibleBounds,
        actionsStyle,
    }
}
