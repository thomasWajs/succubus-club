<template>
    <Image
        ref="dragPlaceholder"
        :key="key + 'dragPlaceholder'"
        :origin="0"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :scale="cardAttrs.scale"
        :visible="dragAttrs.isDragging && gameBus.stackDropGapPosition === null"
    />

    <Image
        ref="image"
        :key="key + 'image'"
        :origin="0"
        :x="dragAttrs.isDragging ? dragAttrs.x : cardAttrs.x"
        :y="dragAttrs.isDragging ? dragAttrs.y : cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :alpha="dragAttrs.isDragging ? CARD_DRAGGING_ALPHA : 1"
        :scale="dragAttrs.isDragging ? dragAttrs.cardScale : cardAttrs.scale"
        @create="onImageCreate"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @pointerdown="onPointerDown"
        @dragstart="onDragStartFromStack"
        @drag="onDrag"
        @dragend="onDragEndFromStack"
        @drop="onDrop"
        @wheel="(...args: [WheelEvent]) => emit('wheel', ...args)"
    >
        <FxGlow
            v-if="showGlow && !dragAttrs.isDragging"
            :key="glowColor"
            :color="glowColor"
            :outerStrength="DEFAULT_GLOW_OUTER_STRENGTH * strengthFactor"
            :innerStrength="DEFAULT_GLOW_INNER_STRENGTH"
            v-bind="glowShape"
        />
    </Image>

    <Rectangle
        v-if="players.isPlayer"
        ref="cardOutline"
        :key="key + 'cardOutline'"
        :visible="!dragAttrs.isDragging && !!outline.color"
        :origin="0"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :width="CARD_WIDTH * cardAttrs.scale"
        :height="CARD_HEIGHT * cardAttrs.scale"
        :lineWidth="outline.thickness"
        :strokeColor="outline.color"
    />

    <!-- Hovered buttons, stacked vertically over the bottom of the card -->
    <template
        v-if="
            cardRegion.is.ashHeap &&
            players.isPlayer &&
            showOverlayButtons &&
            !dragAttrs.isDragging &&
            !gameState.isEngine
        "
    >
        <!-- Move To Library -->
        <ButtonGO
            ref="moveToLibraryButton"
            name="moveToLibraryButton"
            :x="buttons.centerX"
            :y="buttons.moveToLibraryY"
            :width="buttons.width"
            :height="BUTTON_HEIGHT"
            :text="t('wieldStack.toLibraryTop')"
            :textStyle="{ fontSize: '12px' }"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(moveToLibrary)"
        />

        <!-- Move To Hand -->
        <ButtonGO
            ref="moveToHandButton"
            name="moveToHandButton"
            :x="buttons.centerX"
            :y="buttons.moveToHandY"
            :width="buttons.width"
            :height="BUTTON_HEIGHT"
            :text="t('wieldStack.toHand')"
            :textStyle="{ fontSize: '12px' }"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(moveToHand)"
        />

        <!-- Move Into Play -->
        <ButtonGO
            ref="moveIntoPlayButton"
            name="moveIntoPlayButton"
            :x="buttons.centerX"
            :y="buttons.moveIntoPlayY"
            :width="buttons.width"
            :height="BUTTON_HEIGHT"
            :text="t('wieldStack.toPlay')"
            :textStyle="{ fontSize: '12px' }"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(moveIntoPlay)"
        />

        <!-- Move To Removed -->
        <ButtonGO
            ref="moveToRemovedButton"
            name="moveToRemovedButton"
            :x="buttons.centerX"
            :y="buttons.moveToRemovedY"
            :width="buttons.width"
            :height="BUTTON_HEIGHT"
            :text="t('wieldStack.toRemoved')"
            :textStyle="{ fontSize: '12px' }"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(moveToRemoved)"
        />
    </template>

    <!-- Hovered button on non-ash-heap stacks -->
    <template
        v-if="
            !cardRegion.is.ashHeap &&
            !cardRegion.is.removed &&
            players.isPlayer &&
            showOverlayButtons &&
            !dragAttrs.isDragging &&
            !gameState.isEngine
        "
    >
        <!-- Move To Ash Heap -->
        <ButtonGO
            ref="moveToAshHeapButton"
            name="moveToAshHeapButton"
            :x="buttons.centerX"
            :y="buttons.moveToAshHeapY"
            :width="buttons.width"
            :height="BUTTON_HEIGHT"
            :text="t('wieldStack.toAshHeap')"
            :textStyle="{ fontSize: '12px' }"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(moveToAshHeap)"
        />
    </template>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { computed, onBeforeUnmount, onMounted, ref, toRef } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { FxGlow, Image, Rectangle, refObj } from 'phavuer'

import {
    CARD_DRAGGING_ALPHA,
    CARD_HEIGHT,
    CARD_WIDTH,
    DEFAULT_GLOW_INNER_STRENGTH,
    DEFAULT_GLOW_OUTER_STRENGTH,
    WIELD_CARD_Y,
} from '@/shared/const/game.ts'
import { wieldCardX } from '@/client/game/composables/useWieldLayout.ts'
import { Card } from '@/shared/model/Card.ts'
import { CardAttrs, PhaserDataKey, RegionCategory } from '@/client/game/types.ts'
import { useCardClick } from '@/client/game/composables/useCardClick.ts'
import { useCardOutline } from '@/client/game/composables/useCardOutline.ts'
import { useCardDragDrop } from '@/client/game/composables/useCardDragDrop.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { getFreeTableUICamera } from '@/client/game/camera.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { getCardScale, reorderCardIndex } from '@/client/game/utils.ts'
import { useCardTexture } from '@/client/game/composables/useCardTexture.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import ButtonGO from '@/client/game/objects/ButtonGO.vue'
import { playCard } from '@/client/game/declaration.ts'
import { useCardGlow } from '@/client/game/composables/useCardGlow.ts'

const BUTTON_HEIGHT = 24

const { card, cardRegion, displayIndex, reorderable, visibleBounds } = defineProps<{
    card: Card
    cardRegion: AnyCardRegion
    displayIndex: number
    // The row is the whole zone in its order : a dragged card opens a gap in it. Else each card
    // is at its display index
    reorderable: boolean
    visibleBounds: Phaser.Geom.Rectangle
}>()

const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const players = usePlayersStore()
const { displayedTexture } = useCardTexture(card)

const image = refObj<GameObjects.Image>()
const dragPlaceholder = refObj<GameObjects.Image>()
const cardOutline = refObj<GameObjects.Rectangle>()
const moveToLibraryButton = ref<typeof ButtonGO>()
const moveToHandButton = ref<typeof ButtonGO>()
const moveIntoPlayButton = ref<typeof ButtonGO>()
const moveToRemovedButton = ref<typeof ButtonGO>()
const moveToAshHeapButton = ref<typeof ButtonGO>()

const key = computed(() => `wield${card.oid.toString()}`)
const { showGlow, glowColor, strengthFactor, glowShape } = useCardGlow(() => card)

const cardAttrs = computed((): CardAttrs => {
    // When the row is filtered, use the display index as-is (no gap reordering)
    const { index } =
        !reorderable ?
            { index: displayIndex }
        :   reorderCardIndex(
                cardRegion.cards.indexOf(card),
                cardRegion.cards.length,
                gameBus.stackDropGapPosition,
                gameBus.draggedStackCardPosition,
            )

    return {
        category: RegionCategory.WieldCardStack,
        x: wieldCardX(index),
        y: WIELD_CARD_Y,
        rotation: 0,
        scale: getCardScale(RegionCategory.WieldCardStack),
    }
})

/**
 * Buttons, stacked vertically over the bottom of the card, taking its full width
 */

const buttons = computed(() => {
    const width = CARD_WIDTH * cardAttrs.value.scale
    const centerX = cardAttrs.value.x + width / 2
    const bottomEdge = cardAttrs.value.y + CARD_HEIGHT * cardAttrs.value.scale

    return {
        width,
        centerX,
        moveToLibraryY: bottomEdge - BUTTON_HEIGHT * 3.5,
        moveToHandY: bottomEdge - BUTTON_HEIGHT * 2.5,
        moveIntoPlayY: bottomEdge - BUTTON_HEIGHT * 1.5,
        moveToRemovedY: bottomEdge - BUTTON_HEIGHT * 0.5,
        moveToAshHeapY: bottomEdge - BUTTON_HEIGHT * 0.5,
    }
})

function overlayClick(command: () => void) {
    if (!gameBus.declaringTargetOrigin) {
        command()
    }
}

function moveToLibrary() {
    gameMutations.moveCardToRegion.actSelf({
        card,
        fromCardRegion: card.region,
        toCardRegion: card.owner.library,
        position: 0,
    })
}

function moveToHand() {
    gameMutations.moveCardToRegion.actSelf({
        card,
        fromCardRegion: card.region,
        toCardRegion: card.owner.hand,
        position: 0,
    })
}

function moveIntoPlay() {
    playCard({ card })
}

function moveToRemoved() {
    gameMutations.moveCardToRegion.actSelf({
        card,
        fromCardRegion: card.region,
        toCardRegion: card.owner.removed,
        position: 0,
    })
}

function moveToAshHeap() {
    gameMutations.moveCardToRegion.actSelf({
        card,
        fromCardRegion: card.region,
        toCardRegion: card.owner.ashHeap,
        position: 0,
    })
}

/**
 * Save Card model on the Image Game Object
 */

function onImageCreate(image: GameObjects.Image) {
    image.setData(PhaserDataKey.CardOid, card.oid)
    image.setData(PhaserDataKey.CardAttrs, cardAttrs)
}

/**
 * Bring to top
 */

function bringToTop() {
    if (!image.value) {
        return
    }

    const container = image.value.parentContainer
    if (dragPlaceholder.value) {
        container.bringToTop(dragPlaceholder.value)
    }
    container.bringToTop(image.value)
    if (cardOutline.value) {
        container.bringToTop(cardOutline.value)
    }
    for (const button of [
        moveToLibraryButton,
        moveToHandButton,
        moveIntoPlayButton,
        moveToRemovedButton,
        moveToAshHeapButton,
    ]) {
        button.value?.bringToTop()
    }
}

/**
 * Outline on pointer over / selection area
 */

const { showOverlayButtons, isUnderSelectionArea, onPointerOver, onPointerOut, outline } =
    useCardOutline(
        toRef(() => card),
        image,
        true,
        {
            // Free Table : this panel is rendered through the pinned UI camera
            camera: gameState.isFreeTable ? getFreeTableUICamera() : undefined,
            visibleBounds,
        },
    )

onMounted(() => {
    gameBus.stackCardsInGame[card.oid] = { cardOid: card.oid, isUnderSelectionArea }
})
onBeforeUnmount(() => {
    delete gameBus.stackCardsInGame[card.oid]
})

/**
 * Select/Deselect on simple click
 * Context Menu on right click
 */

const { onPointerDown } = useCardClick(
    toRef(() => card),
    false,
)

/**
 * Drag'n'Drop
 */

const { dragAttrs, onDragStart, onDrag, onDragEnd, onDrop } = useCardDragDrop(
    toRef(() => card),
    cardAttrs,
    bringToTop,
)

function onDragStartFromStack() {
    gameBus.draggedStackCardPosition = cardRegion.cards.indexOf(card)
    onDragStart()
}

// A modified version of onDragEnd that unselects the card and resets stack drag state.
function onDragEndFromStack() {
    gameBus.draggedStackCardPosition = null
    onDragEnd()
    gameBus.selectedCards = []
}

/**
 * Expose/Emit
 */

const emit = defineEmits(['wheel'])
</script>
