<template>
    <Rectangle
        ref="overlay"
        key="overlay"
        :origin="0"
        :x="-5000"
        :y="-5000"
        :width="10000"
        :height="10000"
        :fillAlpha="0"
        @pointerdown="onOverlayPointerDown"
    />

    <Rectangle
        key="window"
        :depth="1"
        :origin="0"
        :x="WIELD_X"
        :y="WIELD_Y"
        :width="width"
        :height="height"
        :lineWidth="2"
        :strokeColor="Colors.WIELD_BORDER.color"
        :fillColor="Colors.WIELD_BACKGROUND.color"
    />

    <Container
        key="cardsPanel"
        :depth="2"
        :x="WIELD_X"
        :y="WIELD_Y"
        @create="onCardsPanelCreate"
        @wheel="onWheel"
    >
        <!-- Top Indicator -->
        <Rectangle
            key="topIndicator"
            :origin="0"
            :x="WIELD_X"
            :y="0"
            :width="WIELD_INDICATOR_WIDTH"
            :height="cardsPanelHeight - (hasScroll ? WIELD_SCROLLBAR_HEIGHT : 0)"
            :fillColor="Colors.WIELD_BORDER.color"
            :fillAlpha="0.8"
        />
        <Text
            key="topIndicatorText"
            :text="t('wieldStack.top')"
            :style="INDICATOR_TEXT_STYLE"
            :originY="0.5"
            :originX="0.25"
            :x="WIELD_X + WIELD_INDICATOR_WIDTH / 2"
            :y="cardsPanelHeight / 2"
        />

        <!-- The cards, each at its place in the row : the wheel scrolls from them too -->
        <slot
            :visibleBounds="visibleBounds"
            :onWheel="onWheel"
        />

        <!-- Bottom Indicator -->
        <Rectangle
            key="bottomIndicator"
            :origin="0"
            :x="
                WIELD_X +
                count * WIELD_CARD_DISPLAY_WIDTH +
                WIELD_CARDS_OFFSET +
                WIELD_INDICATOR_WIDTH
            "
            :y="0"
            :width="WIELD_INDICATOR_WIDTH"
            :height="cardsPanelHeight - (hasScroll ? WIELD_SCROLLBAR_HEIGHT : 0)"
            :fillColor="Colors.WIELD_BORDER.color"
            :fillAlpha="0.8"
        />
        <Text
            key="bottomIndicatorText"
            :text="t('wieldStack.bottom')"
            :style="INDICATOR_TEXT_STYLE"
            :originY="0.5"
            :originX="0.25"
            :x="
                WIELD_X +
                count * WIELD_CARD_DISPLAY_WIDTH +
                WIELD_CARDS_OFFSET +
                WIELD_INDICATOR_WIDTH / 2 +
                WIELD_INDICATOR_WIDTH
            "
            :y="cardsPanelHeight / 2"
        />
    </Container>

    <Rectangle
        v-if="hasScroll"
        key="scrollbar"
        :depth="3"
        :origin="0"
        :x="scrollbarX"
        :y="scrollbarY"
        :width="scrollbarWidth"
        :height="WIELD_SCROLLBAR_HEIGHT"
        :fillColor="Colors.WIELD_SCROLLBAR.color"
        :fillAlpha="WIELD_SCROLLBAR_ALPHA"
        @pointerdown="onScrollbarPointerDown"
        @wheel="onWheel"
    />
</template>

<script setup lang="ts">
/**
 * A window over the top area where cards lie in one row, with a scrollbar and the wheel when there
 * are more than it holds : the library searched, the cards looked at. It lays out and scrolls what
 * the slot puts in the row ( the slot gives where the row is visible, and the wheel handler a card
 * passes on ), it knows nothing of the cards. A click outside it asks to close it ( `close` ), and
 * `create` gives the container of the row, for what the owner does on it ( a drop zone ).
 */
import { t } from '@/client/i18n/index.ts'
import { Colors } from '@/client/colors.ts'
import {
    DRAG_DISTANCE_THRESHOLD,
    WIELD_CARD_DISPLAY_WIDTH,
    WIELD_CARDS_OFFSET,
    WIELD_INDICATOR_WIDTH,
    WIELD_SCROLLBAR_ALPHA,
    WIELD_SCROLLBAR_HEIGHT,
    WIELD_X,
    WIELD_Y,
    WORLD_HEIGHT,
} from '@/shared/const/game.ts'
import { Container, Rectangle, refObj, Text, useScene } from 'phavuer'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { computed, onUnmounted, ref, watch } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { display } from '@/client/game/display.ts'
import { useWieldLayout } from '@/client/game/composables/useWieldLayout.ts'
import EventData = Phaser.Types.Input.EventData
import Pointer = Phaser.Input.Pointer

const props = defineProps<{
    // How many cards the slot puts in the row
    count: number
    // The row takes cards dropped on it
    dropZone?: boolean
}>()

const emit = defineEmits<{
    close: []
    create: [cardsPanel: GameObjects.Container]
}>()

const gameState = useGameStateStore()
const scene = useScene()
const { width, height, cardsPanelWidth, cardsPanelHeight, visibleBounds } = useWieldLayout()

const overlay = refObj<GameObjects.Rectangle>()

const INDICATOR_TEXT_STYLE = {
    color: 'white',
    fontSize: '14px',
    wordWrap: { width: 1 },
}

/**
 * Setup wheel scrolling
 */

let cardsPanel: GameObjects.Container | undefined
let isDraggingScrollbar = false
let dragScrollbarStartX = 0
let initialScrollbarX = 0
const scrollbarX = ref(0)
const scrollbarY = WIELD_Y + cardsPanelHeight - WIELD_SCROLLBAR_HEIGHT
const scrollbarWidth = ref(0)

const totalCardsWidth = computed(() => {
    return props.count * WIELD_CARD_DISPLAY_WIDTH + WIELD_CARDS_OFFSET + WIELD_INDICATOR_WIDTH * 2
})

const hasScroll = computed(() => {
    return totalCardsWidth.value > cardsPanelWidth
})

function updateScrollbar() {
    if (!cardsPanel) {
        return
    }

    if (!hasScroll.value) {
        // Reset position when no scrolling is needed
        cardsPanel.x = 0
        return
    }

    const contentRatio = cardsPanelWidth / totalCardsWidth.value
    scrollbarWidth.value = Math.max(30, cardsPanelWidth * contentRatio)
    const scrollProgress = -cardsPanel.x / (totalCardsWidth.value - cardsPanelWidth)
    scrollbarX.value = WIELD_X + (cardsPanelWidth - scrollbarWidth.value) * scrollProgress
}

watch(() => props.count, updateScrollbar)

function onCardsPanelCreate(created: GameObjects.Container) {
    cardsPanel = created

    // Set Interactive to listen to drop and wheel events
    cardsPanel.setInteractive({
        // wider hit area for easier grabbing
        hitArea: new Phaser.Geom.Rectangle(
            WIELD_X,
            WIELD_Y,
            100 * WIELD_CARD_DISPLAY_WIDTH, // Scroll up to 100 cards, should be enough
            cardsPanelHeight,
        ),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        dropZone: props.dropZone ?? false,
    })

    // Add a mask to hide cards overflowing from the cards panel
    const graphics = scene.make.graphics()
    graphics.fillRect(WIELD_X, WIELD_Y, cardsPanelWidth, cardsPanelHeight)
    graphics.fillRect(
        WIELD_X,
        cardsPanelHeight,
        width,
        gameState.isFreeTable ? display.actualHeight : WORLD_HEIGHT,
    )
    const mask = new Phaser.Display.Masks.GeometryMask(scene, graphics)
    cardsPanel.setMask(mask)

    cardsPanel.x = 0
    // Create scrollbar
    updateScrollbar()

    emit('create', cardsPanel)
}

function onScrollbarPointerDown(pointer: Phaser.Input.Pointer, {}, {}, event: EventData) {
    event.stopPropagation()

    isDraggingScrollbar = true
    dragScrollbarStartX = pointer.x / display.scale
    // Calculate the offset relative to the scrollbar's current position, not the container
    initialScrollbarX = scrollbarX.value - WIELD_X

    scene.input.on('pointermove', onScrollbarPointerMove)
    scene.input.on('pointerup', onScrollbarPointerUp)
}

function onScrollbarPointerMove(pointer: Phaser.Input.Pointer) {
    if (!isDraggingScrollbar || !cardsPanel) {
        return
    }

    const deltaX = pointer.x / display.scale - dragScrollbarStartX
    const scrollProgress = Phaser.Math.Clamp(
        (initialScrollbarX + deltaX) / (cardsPanelWidth - scrollbarWidth.value),
        0,
        1,
    )

    cardsPanel.x = -scrollProgress * (totalCardsWidth.value - cardsPanelWidth)
    updateScrollbar()
}

function onScrollbarPointerUp({}) {
    isDraggingScrollbar = false

    // Remove the scene listeners
    scene.input.off('pointermove', onScrollbarPointerMove)
    scene.input.off('pointerup', onScrollbarPointerUp)
}

function onWheel({}, {}, deltaX: number, {}, event: EventData) {
    // Stop the wheel event here so it doesn't also reach the Free Table
    // camera's scene-level 'wheel' listener ( see setupCameraControls() in
    // camera.ts ), which would otherwise zoom the table underneath the panel.
    // Done unconditionally - even when the row is too short to scroll - so
    // scrolling anywhere over the browser never zooms the table.
    event.stopPropagation()

    if (!cardsPanel || totalCardsWidth.value < cardsPanelWidth) {
        return
    }

    cardsPanel.x -= deltaX * 0.5
    cardsPanel.x = Phaser.Math.Clamp(cardsPanel.x, -totalCardsWidth.value + cardsPanelWidth, 0)
    updateScrollbar()
}

/**
 * The full-screen dismiss backdrop, left hit-testable, would shadow the table's drop zone during a
 * drag ( hitTestPointer stops at the first camera with any hit, see input.ts ) : it is disabled for
 * the drag.
 */

function onDragStart() {
    if (overlay.value?.input) {
        overlay.value.input.enabled = false
    }
}

function onDragEnd() {
    if (overlay.value?.input) {
        overlay.value.input.enabled = true
    }
}

scene.input.on(Phaser.Input.Events.DRAG_START, onDragStart)
scene.input.on(Phaser.Input.Events.DRAG_END, onDragEnd)

/**
 * Close when clicking outside of the window.
 *
 * The press itself can't close it : it may be the start of a selection area
 * reaching into the row. Only a release close to where the press happened
 * is a click.
 */
let overlayPressTime: number | null = null

function onOverlayPointerDown(pointer: Pointer) {
    overlayPressTime = pointer.downTime
}

function onScenePointerUp(pointer: Pointer) {
    const wasPressedOnOverlay = overlayPressTime === pointer.downTime
    overlayPressTime = null

    if (
        wasPressedOnOverlay &&
        Phaser.Math.Distance.Between(pointer.downX, pointer.downY, pointer.upX, pointer.upY) <=
            DRAG_DISTANCE_THRESHOLD
    ) {
        emit('close')
    }
}

scene.input.on(Phaser.Input.Events.POINTER_UP, onScenePointerUp)
onUnmounted(() => {
    scene.input.off(Phaser.Input.Events.DRAG_START, onDragStart)
    scene.input.off(Phaser.Input.Events.DRAG_END, onDragEnd)
    scene.input.off(Phaser.Input.Events.POINTER_UP, onScenePointerUp)
})
</script>
