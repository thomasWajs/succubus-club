<template>
    <!-- Above the card, shown as long as the vampire is influenced up to its capacity -->
    <template v-if="show">
        <FxButtonRipple
            v-if="ripple"
            :key="'ripple' + ripple"
            :x="x"
            :y="y"
            :width="INFLUENCE_ROW_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="rotation"
            :color="Colors.MOVE_TO_READY_HINT.color"
            @complete="ripple = 0"
        />
        <ButtonGO
            ref="button"
            name="moveToReadyButton"
            :x="x"
            :y="y"
            :width="INFLUENCE_ROW_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="rotation"
            icon="chevron-up"
            :text="t('hoverButtons.ready')"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            :backgroundColor="Colors.MOVE_TO_READY_BUTTON"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="onClick"
        />
    </template>

    <!-- Preview : where the card will land in the ready region -->
    <Container
        v-if="show && hovered"
        ref="previewContainer"
    >
        <Image
            :origin="0.5"
            :x="preview.center.x"
            :y="preview.center.y"
            :texture="texture.textureName"
            :frame="texture.frameName"
            :scale="preview.scale"
            :rotation="preview.rotation"
            :alpha="PREVIEW_ALPHA"
        />
        <DashedRectangleGO
            :x="preview.x"
            :y="preview.y"
            :width="preview.width"
            :height="preview.height"
            :color="Colors.MOVE_TO_READY_HINT.color"
        />
        <CurvedArrowGO
            v-if="preview.arrow"
            :arrow="preview.arrow"
            :color="Colors.MOVE_TO_READY_HINT.color"
            :alpha="PREVIEW_ARROW_ALPHA"
        />
    </Container>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { computed, nextTick, ref, watch } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { Container, Image, refObj } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import { Card } from '@/shared/model/Card.ts'
import { Arrow } from '@/shared/types/state.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { RegionCategory } from '@/client/game/types.ts'
import { cardHalfExtents, findReadySpot, getCardScale } from '@/client/game/utils.ts'
import { CardTexture } from '@/client/game/composables/useCardTexture.ts'
import {
    INFLUENCE_BUTTON_HEIGHT,
    INFLUENCE_BUTTON_TEXT_STYLE,
    INFLUENCE_ROW_WIDTH,
} from '@/client/game/composables/useCardOverlays.ts'
import ButtonGO from '@/client/game/objects/ButtonGO.vue'
import CurvedArrowGO from '@/client/game/objects/CurvedArrowGO.vue'
import DashedRectangleGO from '@/client/game/objects/DashedRectangleGO.vue'
import FxButtonRipple from '@/client/game/objects/FxButtonRipple.vue'
import Pointer = Phaser.Input.Pointer

/**
 * Move To Ready : a button above an uncontrolled vampire influenced up to its capacity, bringing
 * it into the ready region on the first free spot ( see findReadySpot ). Hovering it previews the
 * landing spot ( ghost card, dashed outline and arrow ).
 *
 * Mounted with every card in play, even when the button doesn't show : the ripple plays when the
 * vampire reaches its capacity, which a component mounted at that moment couldn't tell.
 */
const {
    card,
    x,
    y,
    scale = 1,
    rotation = 0,
    hidden = false,
} = defineProps<{
    card: Card
    // The button center
    x: number
    y: number
    scale?: number
    rotation?: number
    texture: CardTexture
    // Hidden while the card is dragged or tweened
    hidden?: boolean
}>()

const emit = defineEmits<{
    (e: 'pointerover', pointer: Pointer): void
    (e: 'pointerout', pointer: Pointer): void
    // While declaring a target, a click on the button stands for a click on the card
    (e: 'pointerdown', pointer: Pointer): void
}>()

const PREVIEW_ALPHA = 0.35
const PREVIEW_ARROW_ALPHA = 0.85
const PREVIEW_FADE_IN = 120

const players = usePlayersStore()
const gameBus = useGameBusStore()

const button = ref<typeof ButtonGO>()
const previewContainer = refObj<GameObjects.Container>()

const canMoveToReady = computed(
    () => players.isPlayer && card.canMoveToReady() && card.controller == players.selfPlayer,
)

const show = computed(() => canMoveToReady.value && !hidden)

// A ripple when the vampire reaches its capacity ( each new key plays it once, reset
// when played ). Not when the card is displayed already full, e.g. on game load.
const ripple = ref(0)
watch(canMoveToReady, (now, before) => {
    if (now && !before) {
        ripple.value++
    }
})

/**
 * Pointer
 */

const hovered = ref(false)

function onPointerOver(pointer: Pointer) {
    hovered.value = true
    emit('pointerover', pointer)
}

function onPointerOut(pointer: Pointer) {
    hovered.value = false
    emit('pointerout', pointer)
}

function onClick(pointer: Pointer) {
    if (gameBus.declaringTargetOrigin) {
        emit('pointerdown', pointer)
        return
    }
    if (!canMoveToReady.value) {
        return
    }
    const toCardRegion = card.controller.ready
    const { x, y } = findReadySpot(card, toCardRegion)
    gameMutations.moveCardToRegion.actSelf({
        card,
        fromCardRegion: card.region,
        toCardRegion,
        x,
        y,
    })
}

/**
 * Preview
 */

// Cards of the ready region may have been raised above this card by a hover : the
// preview goes over everything of the play area. Fades in.
watch(previewContainer, async container => {
    if (!container) {
        return
    }
    container.setAlpha(0)
    await nextTick()
    container.parentContainer?.bringToTop(container)
    container.scene?.tweens.add({
        targets: container,
        alpha: 1,
        duration: PREVIEW_FADE_IN,
        ease: 'Quad.out',
    })
})

const preview = computed(() => {
    const ready = card.controller.ready
    const previewScale = getCardScale(RegionCategory.Table, ready)
    const { halfWidth, halfHeight } = cardHalfExtents(card, previewScale)
    const spot = findReadySpot(card, ready)
    const center = { x: spot.x + halfWidth, y: spot.y + halfHeight }

    // From the top of the button to the edge of the ghost card, so the arrow head shows.
    // No arrow when the button sits inside the ghost card.
    const from = { x, y: y - (INFLUENCE_BUTTON_HEIGHT / 2) * scale }
    const dx = center.x - from.x
    const dy = center.y - from.y
    const toEdge = Math.min(
        dx ? halfWidth / Math.abs(dx) : Infinity,
        dy ? halfHeight / Math.abs(dy) : Infinity,
    )
    const arrow: Arrow | null =
        toEdge < 1 ? { from, to: { x: center.x - dx * toEdge, y: center.y - dy * toEdge } } : null

    return {
        x: spot.x,
        y: spot.y,
        width: halfWidth * 2,
        height: halfHeight * 2,
        center,
        scale: previewScale,
        rotation: card.isLocked ? Math.PI / 2 : 0,
        arrow,
    }
})

function bringToTop() {
    button.value?.bringToTop()
}

defineExpose({
    bringToTop,
})
</script>
