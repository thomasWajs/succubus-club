<template>
    <!-- Drag Placeholder -->
    <Image
        ref="dragPlaceholder"
        :key="key + 'dragPlaceholder'"
        :origin="0.5"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :scale="cardScale"
        :rotation="cardAttrs.rotation"
        :tween="rotationTween"
        :visible="dragAttrs.isDragging"
    />

    <!-- Glow backdrop : a copy of the card, behind it, carrying the glow FX. Phaser
    renders FX off-screen at CSS resolution, so FX on the card image itself would blur
    it on HiDPI screens. Only the glow around the card shows, the card stays sharp. -->
    <Image
        ref="glowBackdrop"
        :key="key + 'glowBackdrop'"
        :origin="0.5"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :scale="cardAttrs.scale"
        :rotation="cardAttrs.rotation"
        :tween="rotationTween"
        :visible="(showGlowEffect || isPinged) && !dragAttrs.isDragging"
    >
        <!-- Glow effect for "isDuringCurrentPhase" -->
        <FxGlow
            v-if="showGlowEffect"
            :color="Colors.CARD_GLOW.color"
            :outerStrength="CARD_IN_PLAY_GLOW_OUTER_STRENGTH"
            :innerStrength="CARD_IN_PLAY_GLOW_INNER_STRENGTH"
        />

        <FxPingCard
            v-if="isPinged"
            :tint="pingTint"
        />
    </Image>

    <!-- Main Card Image -->
    <Image
        ref="image"
        :key="key + 'image'"
        :origin="0.5"
        :x="
            dragAttrs.isDragging ?
                dragAttrs.x + (cardAttrs.offsetX ?? 0) * dragAttrs.scaleRatio
            :   cardAttrs.x
        "
        :y="
            dragAttrs.isDragging ?
                dragAttrs.y + (cardAttrs.offsetY ?? 0) * dragAttrs.scaleRatio
            :   cardAttrs.y
        "
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :alpha="dragAttrs.isDragging ? CARD_DRAGGING_ALPHA : 1"
        :scale="dragAttrs.isDragging ? dragAttrs.cardScale : cardAttrs.scale"
        :rotation="cardAttrs.rotation"
        :tween="rotationTween"
        @create="onImageCreate"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @pointerdown="onPointerDown"
        @dragstart="dispatchDragStart"
        @drag="dispatchDrag"
        @dragend="dispatchDragEnd"
        @drop="dispatchDrop"
    />

    <!-- Ping colour pulse over the card, alpha tweened by FxPingCard -->
    <Image
        ref="pingTint"
        :key="key + 'pingTint'"
        :origin="0.5"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :scale="cardAttrs.scale"
        :rotation="cardAttrs.rotation"
        :tween="rotationTween"
        :alpha="0"
        :visible="isPinged && !dragAttrs.isDragging"
        @create="onPingTintCreate"
    />

    <!-- Card Outline -->
    <Rectangle
        v-if="players.isPlayer"
        ref="cardOutline"
        :key="key + 'cardOutline'"
        :visible="!!getCardOutlineColor"
        :origin="0.5"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :width="displaySize.width"
        :height="displaySize.height"
        :rotation="cardAttrs.rotation"
        :lineWidth="CARD_OUTLINE_THICKNESS"
        :strokeColor="getCardOutlineColor"
        :tween="rotationTween"
    />

    <!-- Blood Counter -->
    <template v-if="card.blood > 0 || (card.isMinion() && !isTweening)">
        <!-- Red Circle -->
        <Circle
            ref="bloodCounterCircle"
            :key="key + 'bloodCircle'"
            :radius="COUNTER_RADIUS"
            :fillColor="Colors.BLOOD_COUNTER_FILL.color"
            :fillAlpha="1"
            :lineWidth="COUNTER_OUTLINE_THICKNESS"
            :strokeColor="Colors.COUNTER_OUTLINE.color"
            :origin="0.5"
            :x="overlays.blood.x"
            :y="overlays.blood.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
        <Text
            ref="bloodCounterText"
            :key="key + 'bloodText'"
            :text="card.blood.toString()"
            :style="COUNTER_TEXT_STYLE"
            :origin="0.5"
            :x="overlays.blood.x"
            :y="overlays.blood.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />

        <!-- Hovered change blood -->
        <template v-if="showOverlay">
            <!-- Burn Blood -->
            <ButtonGO
                ref="burnBloodButton"
                :key="key + 'burnBloodButton'"
                name="burnBloodButton"
                :x="overlays.burnBlood.x"
                :y="overlays.burnBlood.y"
                :width="OVERLAY_BUTTON_SIZE"
                :height="OVERLAY_BUTTON_SIZE"
                :scale="scale"
                :rotation="ownerFacingRotation"
                text="-"
                @pointerover="onPointerOver"
                @pointerout="onPointerOut"
                @click="overlayClick($event, commands.BurnBlood.cardAction)"
            />

            <!-- Gain Blood -->
            <ButtonGO
                ref="gainBloodButton"
                :key="key + 'gainBloodButton'"
                name="gainBloodButton"
                :x="overlays.gainBlood.x"
                :y="overlays.gainBlood.y"
                :width="OVERLAY_BUTTON_SIZE"
                :height="OVERLAY_BUTTON_SIZE"
                :scale="scale"
                :rotation="ownerFacingRotation"
                text="+"
                @pointerover="onPointerOver"
                @pointerout="onPointerOut"
                @click="overlayClick($event, commands.GainBlood.cardAction)"
            />
        </template>
    </template>

    <!-- Hovered buttons -->
    <template v-if="showOverlay">
        <!-- Ash Heap -->
        <ButtonGO
            v-if="card.isIn.controlled && !card.isMinion()"
            ref="ashHeapButton"
            :key="key + 'ashHeapButton'"
            name="ashHeapButton"
            :x="overlays.ashHeap.x"
            :y="overlays.ashHeap.y"
            :width="ASH_HEAP_BUTTON_SIZE"
            :height="ASH_HEAP_BUTTON_SIZE"
            :scale="scale"
            :rotation="ownerFacingRotation"
            icon="burn"
            :iconColor="Colors.BURN_ICON"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick($event, commands.MoveToAshHeap.cardAction)"
        />

        <!-- Influence -->
        <ButtonGO
            v-if="canInfluence"
            ref="influenceButton"
            :key="key + 'influenceButton'"
            name="influenceButton"
            :x="overlays.influence.x"
            :y="overlays.influence.y"
            :width="INFLUENCE_BUTTON_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="ownerFacingRotation"
            text="Influ"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick($event, commands.Influence.cardAction)"
        />

        <!-- Retro : the inverse of Influence, left of its button -->
        <ButtonGO
            v-if="canRetro"
            ref="retroButton"
            :key="key + 'retroButton'"
            name="retroButton"
            :x="overlays.retro.x"
            :y="overlays.retro.y"
            :width="INFLUENCE_BUTTON_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="ownerFacingRotation"
            text="Retro"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick($event, commands.Retro.cardAction)"
        />
    </template>

    <!-- Move To Ready : above the card, shown as long as the vampire is influenced up to its capacity -->
    <template v-if="showMoveToReady">
        <FxButtonRipple
            v-if="moveToReadyRipple"
            :key="key + 'moveToReadyRipple' + moveToReadyRipple"
            :x="overlays.moveToReady.x"
            :y="overlays.moveToReady.y"
            :width="INFLUENCE_ROW_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="ownerFacingRotation"
            :color="Colors.MOVE_TO_READY_HINT.color"
            @complete="moveToReadyRipple = 0"
        />
        <ButtonGO
            ref="moveToReadyButton"
            :key="key + 'moveToReadyButton'"
            name="moveToReadyButton"
            :x="overlays.moveToReady.x"
            :y="overlays.moveToReady.y"
            :width="INFLUENCE_ROW_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="ownerFacingRotation"
            icon="chevron-up"
            text="Ready"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            :backgroundColor="Colors.MOVE_TO_READY_BUTTON"
            @pointerover="onMoveToReadyOver"
            @pointerout="onMoveToReadyOut"
            @click="overlayClick($event, moveToReady)"
        />
    </template>

    <template v-if="card.greenCounter > 0">
        <Circle
            ref="greenCounterCircle"
            :key="key + 'greenCircle'"
            :radius="COUNTER_RADIUS"
            :fillColor="Colors.GREEN_COUNTER_FILL.color"
            :fillAlpha="1"
            :lineWidth="COUNTER_OUTLINE_THICKNESS"
            :strokeColor="Colors.COUNTER_OUTLINE.color"
            :origin="0.5"
            :x="overlays.greenCounters.x"
            :y="overlays.greenCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
        <Text
            ref="greenCounterText"
            :key="key + 'greenText'"
            :text="card.greenCounter.toString()"
            :style="COUNTER_TEXT_STYLE"
            :origin="0.5"
            :x="overlays.greenCounters.x"
            :y="overlays.greenCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
    </template>

    <template v-if="card.orangeCounter > 0">
        <Circle
            ref="orangeCounterCircle"
            :key="key + 'orangeCircle'"
            :radius="COUNTER_RADIUS"
            :fillColor="Colors.ORANGE_COUNTER_FILL.color"
            :fillAlpha="1"
            :lineWidth="COUNTER_OUTLINE_THICKNESS"
            :strokeColor="Colors.COUNTER_OUTLINE.color"
            :origin="0.5"
            :x="overlays.orangeCounters.x"
            :y="overlays.orangeCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
        <Text
            ref="orangeCounterText"
            :key="key + 'orangeText'"
            :text="card.orangeCounter.toString()"
            :style="COUNTER_TEXT_STYLE"
            :origin="0.5"
            :x="overlays.orangeCounters.x"
            :y="overlays.orangeCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
    </template>

    <template v-if="card.purpleCounter > 0">
        <Circle
            ref="purpleCounterCircle"
            :key="key + 'purpleCircle'"
            :radius="COUNTER_RADIUS"
            :fillColor="Colors.PURPLE_COUNTER_FILL.color"
            :fillAlpha="1"
            :lineWidth="COUNTER_OUTLINE_THICKNESS"
            :strokeColor="Colors.COUNTER_OUTLINE.color"
            :origin="0.5"
            :x="overlays.purpleCounters.x"
            :y="overlays.purpleCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
        <Text
            ref="purpleCounterText"
            :key="key + 'purpleText'"
            :text="card.purpleCounter.toString()"
            :style="COUNTER_TEXT_STYLE"
            :origin="0.5"
            :x="overlays.purpleCounters.x"
            :y="overlays.purpleCounters.y"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
    </template>

    <template
        v-for="(marker, index) in card.markers"
        :key="`${marker}${index}`"
    >
        <Rectangle
            :ref="el => registerMarkersRectangles(index, el as typeof Rectangle | null)"
            :originX="0.5"
            :originY="0.5"
            :x="getMarkerPosition(index).x"
            :y="getMarkerPosition(index).y"
            :width="MARKER_WIDTH_PER_CHAR * marker.length + MARKER_PADDING"
            :height="MARKER_HEIGHT"
            :fillColor="Colors.MARKERS_FILL.color"
            :fillAlpha="Colors.MARKERS_FILL.alphaGL"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
        <Text
            :ref="el => registerMarkersTexts(index, el as typeof Text | null)"
            :originX="0.5"
            :originY="0.5"
            :x="getMarkerPosition(index).x"
            :y="getMarkerPosition(index).y"
            :text="marker"
            :style="MARKERS_TEXT_STYLE"
            :scale="scale"
            :rotation="ownerFacingRotation"
        />
    </template>

    <!-- Floating cost indicator ( automatic cost payment ) -->
    <FxCardCost
        v-if="cardCost"
        :key="key + 'cost' + cardCost.seq"
        :blood="cardCost.blood"
        :pool="cardCost.pool"
        :x="cardAttrs.x"
        :y="cardAttrs.y - (cardAttrs.offsetY ?? 0) - 8 * scale"
        :riseDistance="(cardAttrs.offsetY ?? 0) * 1.6"
        :scale="scale"
    />

    <!-- Move To Ready preview : where the card will land in the ready region -->
    <Container
        v-if="showMoveToReady && moveToReadyHovered"
        ref="readyPreviewContainer"
        :key="key + 'readyPreview'"
    >
        <Image
            :origin="0.5"
            :x="readyPreview.center.x"
            :y="readyPreview.center.y"
            :texture="displayedTexture.textureName"
            :frame="displayedTexture.frameName"
            :scale="readyPreview.scale"
            :rotation="readyPreview.rotation"
            :alpha="READY_PREVIEW_ALPHA"
        />
        <DashedRectangleGO
            :x="readyPreview.x"
            :y="readyPreview.y"
            :width="readyPreview.width"
            :height="readyPreview.height"
            :color="Colors.MOVE_TO_READY_HINT.color"
        />
        <CurvedArrowGO
            v-if="readyPreview.arrow"
            :arrow="readyPreview.arrow"
            :color="Colors.MOVE_TO_READY_HINT.color"
            :alpha="READY_PREVIEW_ARROW_ALPHA"
        />
    </Container>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { Circle, Container, FxGlow, Image, Rectangle, refObj, Text } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import {
    CARD_DRAGGING_ALPHA,
    CARD_HEIGHT,
    CARD_IN_PLAY_BASE_SCALE,
    CARD_IN_PLAY_GLOW_INNER_STRENGTH,
    CARD_IN_PLAY_GLOW_OUTER_STRENGTH,
    CARD_OUTLINE_THICKNESS,
    CARD_WIDTH,
    COUNTER_HOVER_OFFSET_MULTIPLIER,
    COUNTER_OUTLINE_THICKNESS,
    COUNTER_RADIUS,
    COUNTER_TEXT_STYLE,
    MARKER_HEIGHT,
    MARKER_MARGIN_TOP,
    MARKER_PADDING,
    MARKER_WIDTH_PER_CHAR,
    MARKERS_CARD_GAP,
    MARKERS_TEXT_STYLE,
    OVERLAY_BUTTON_EDGE_GAP,
    OVERLAY_BUTTON_SIZE,
} from '@/shared/const/game.ts'
import { Card } from '@/shared/model/Card.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { Point2D } from '@/shared/types/model.ts'
import { rotateAroundPivot } from '@/shared/state/freeTableLayout.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { CardAttrs, CardDragEvent, PhaserDataKey, RegionCategory } from '@/client/game/types.ts'
import { useCardClick } from '@/client/game/composables/useCardClick.ts'
import { useCardOutline } from '@/client/game/composables/useCardOutline.ts'
import {
    cardHalfExtents,
    findReadySpot,
    getCardScale,
    getRegionScale,
} from '@/client/game/utils.ts'
import { Arrow } from '@/shared/types/state.ts'
import ButtonGO from '@/client/game/objects/ButtonGO.vue'
import CurvedArrowGO from '@/client/game/objects/CurvedArrowGO.vue'
import DashedRectangleGO from '@/client/game/objects/DashedRectangleGO.vue'
import FxButtonRipple from '@/client/game/objects/FxButtonRipple.vue'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useCardDragDrop } from '@/client/game/composables/useCardDragDrop.ts'
import FxPingCard from './FxPingCard.vue'
import FxCardCost from './FxCardCost.vue'
import { useCardTexture } from '@/client/game/composables/useCardTexture.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import Pointer = Phaser.Input.Pointer

const { card, regionName } = defineProps<{
    card: Card
    regionName: string
}>()

const key = computed(() => regionName + card.oid.toString())

const gameState = useGameStateStore()
const players = usePlayersStore()
const gameBus = useGameBusStore()
const commands = useCommands()
const { displayedTexture } = useCardTexture(card)
const { glowInPlayEnabled } = useUIFeatures()

const image = refObj<GameObjects.Image>()
const glowBackdrop = refObj<GameObjects.Image>()
const pingTint = refObj<GameObjects.Image>()
const cardOutline = refObj<GameObjects.Rectangle>()
const bloodCounterCircle = refObj<GameObjects.Arc>()
const bloodCounterText = refObj<GameObjects.Text>()
const greenCounterCircle = refObj<GameObjects.Arc>()
const greenCounterText = refObj<GameObjects.Text>()
const orangeCounterCircle = refObj<GameObjects.Arc>()
const orangeCounterText = refObj<GameObjects.Text>()
const purpleCounterCircle = refObj<GameObjects.Arc>()
const purpleCounterText = refObj<GameObjects.Text>()
const markersRectangles = [] as (GameObjects.Rectangle | null)[]
const markersTexts = [] as (GameObjects.Text | null)[]

const burnBloodButton = ref<typeof ButtonGO>()
const gainBloodButton = ref<typeof ButtonGO>()
const ashHeapButton = ref<typeof ButtonGO>()
const influenceButton = ref<typeof ButtonGO>()
const retroButton = ref<typeof ButtonGO>()
const moveToReadyButton = ref<typeof ButtonGO>()
const readyPreviewContainer = refObj<GameObjects.Container>()

function registerMarkersRectangles(index: number, rectangle: typeof Rectangle | null) {
    markersRectangles[index] = rectangle?.object ?? null
}
function registerMarkersTexts(index: number, text: typeof Text | null) {
    markersTexts[index] = text?.object ?? null
}

const scale = computed(() => getRegionScale(card.region))
const cardScale = computed(() => getCardScale(RegionCategory.Table, card.region))

// Floating cost indicator for this card ( automatic cost payment )
const cardCost = computed(() => gameBus.cardCosts[card.oid])

// This is available in image.value.displayWidth and image.value.displayHeight
// but it's not reactive, so we need to recompute it every time the card size changes
const displaySize = computed(() => {
    return {
        width: CARD_WIDTH * (cardScale.value ?? 0),
        height: CARD_HEIGHT * (cardScale.value ?? 0),
    }
})

// The card's own controller-facing rotation, in Free Table mode, toward the
// table center - purely cosmetic ( see PlayerWidget.vue / freeTableLayout.ts ).
// Layered on top of the tap rotation below ; doesn't affect offsetX/offsetY,
// so the logical center used for overlap/grid-snap stays axis-aligned.
const ownerFacingRotation = computed(() => card.facingRotation())

const cardAttrs = computed((): CardAttrs => {
    const { halfWidth: offsetX, halfHeight: offsetY } = cardHalfExtents(card, cardScale.value ?? 0)

    return {
        category: RegionCategory.Table,
        x: card.x + offsetX,
        y: card.y + offsetY,
        offsetX,
        offsetY,
        rotation: ownerFacingRotation.value + (card.isLocked ? Math.PI / 2 : 0),
        scale: cardScale.value,
    }
})

// cardAttrs watcher for non-declarative programming
watch(cardAttrs, (newAttrs, oldAttrs) => {
    if (oldAttrs.rotation !== newAttrs.rotation) {
        startRotationTween(newAttrs, oldAttrs)
    }
})

/**
 * Save Card model on the Image Game Object
 */

function onImageCreate(image: GameObjects.Image) {
    image.setData(PhaserDataKey.CardOid, card.oid)
    image.setData(PhaserDataKey.CardAttrs, cardAttrs)
}

/**
 * Tweens
 */

const ROTATION_TWEEN_DURATION = 150

const isTweening = ref(false)
const rotationTween = ref({})

function startRotationTween(newAttrs: CardAttrs, oldAttrs: CardAttrs) {
    isTweening.value = true
    rotationTween.value = {
        props: {
            rotation: { getStart: () => oldAttrs.rotation, getEnd: () => newAttrs.rotation },
            x: { getStart: () => oldAttrs.x, getEnd: () => newAttrs.x },
            y: { getStart: () => oldAttrs.y, getEnd: () => newAttrs.y },
        },
        duration: ROTATION_TWEEN_DURATION,
        onComplete: () => (isTweening.value = false),
    }
}

/**
 * Glow effect on usable card, depending on the phase of the turn.
 */

const showGlowEffect = computed(
    () => glowInPlayEnabled.value && card.isDuringCurrentPhase() && !dragAttrs.isDragging,
)

/**
 * Ping
 */

const isPinged = computed(() => gameBus.pingedCards.includes(card.oid))

function onPingTintCreate(tint: GameObjects.Image) {
    // Flat colour following the card shape, rounded corners included
    tint.setTintFill(Colors.CARD_PING.color)
}

/**
 * Bring to top
 */

function bringToTop() {
    if (!image.value) {
        return
    }

    const container = image.value.parentContainer
    if (glowBackdrop.value) container.bringToTop(glowBackdrop.value)
    container.bringToTop(image.value)

    for (const gameObject of [
        pingTint,
        greenCounterCircle,
        greenCounterText,
        orangeCounterCircle,
        orangeCounterText,
        purpleCounterCircle,
        purpleCounterText,
        bloodCounterCircle,
        bloodCounterText,
        cardOutline,
    ]) {
        if (gameObject.value) container.bringToTop(gameObject.value)
    }
    for (const button of [
        burnBloodButton,
        gainBloodButton,
        ashHeapButton,
        influenceButton,
        retroButton,
        moveToReadyButton,
    ]) {
        button.value?.bringToTop()
    }
    markersRectangles.forEach(rectangle => {
        if (rectangle) container.bringToTop(rectangle)
    })
    markersTexts.forEach(text => {
        if (text) container.bringToTop(text)
    })

    // If the player is ousted, the ousted overlay always takes precedence
    const bringOustedToTop = container.getData(PhaserDataKey.BringOustedToTop)
    bringOustedToTop?.()
}

/**
 * Overlay ( counters & buttons )
 */

const ASH_HEAP_BUTTON_SIZE = OVERLAY_BUTTON_SIZE * 0.8
const INFLUENCE_BUTTON_TEXT_STYLE = { fontSize: '12px' }
// Influence and Retro share one row along the card edge, in two halves : Retro on the left,
// Influence on the right. Influence keeps its half when there's no blood to retro, so it
// doesn't jump.
const INFLUENCE_ROW_WIDTH = CARD_WIDTH * CARD_IN_PLAY_BASE_SCALE * 0.95
const INFLUENCE_ROW_GAP = 0
const INFLUENCE_BUTTON_WIDTH = (INFLUENCE_ROW_WIDTH - INFLUENCE_ROW_GAP) / 2
const INFLUENCE_BUTTON_HEIGHT = 30

const canInfluence = computed(() => card.canBeInfluenced() && card.controller == players.selfPlayer)
const canRetro = computed(() => canInfluence.value && card.blood > 0)

const showOverlay = computed(() => {
    return (
        showOverlayButtons.value &&
        gameBus.selectedCards.length <= 1 &&
        players.isPlayer &&
        !dragAttrs.isDragging &&
        !isTweening.value
    )
})

function overlayClick(pointer: Pointer, command: (card: Card) => void) {
    if (gameBus.declaringTargetOrigin) {
        onPointerDown(pointer)
    } else {
        command(card)
    }
}

// Overlay positions ( counters, buttons, markers ) are computed in the card's own
// unrotated frame ( corners of the axis-aligned bounding box ). In Free Table mode,
// the card image is spun in place around its center via ownerFacingRotation, so those
// points need the same rotation applied around that center to stay glued to their corner.
function rotateAroundCardCenter(point: Point2D): Point2D {
    return rotateAroundPivot(
        point,
        { x: cardAttrs.value.x, y: cardAttrs.value.y },
        ownerFacingRotation.value,
    )
}

// Positions for overlays
const overlays = computed(() => {
    const counterRadius = (COUNTER_RADIUS + COUNTER_OUTLINE_THICKNESS) * scale.value
    const overOffset = showOverlay.value ? counterRadius * COUNTER_HOVER_OFFSET_MULTIPLIER + 3 : 0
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
        influenceY

    // Unlocked card
    if (!card.isLocked) {
        purpleCounterX = card.x + displaySize.value.width / 2
        purpleCounterY = card.y + displaySize.value.height - counterRadius
        bloodX = baseBloodX + displaySize.value.width
        bloodY = card.y + counterRadius
        greenCounterY = card.y + displaySize.value.height - counterRadius
        orangeCounterX = card.x + displaySize.value.width - counterRadius
        orangeCounterY = card.y + displaySize.value.height - counterRadius
        ashHeapX = card.x + displaySize.value.width - ashHeapInset
        ashHeapY = card.y + displaySize.value.height - ashHeapInset
        influenceX = card.x + displaySize.value.width / 2
        influenceY = card.y + displaySize.value.height - influenceInset
    }
    // Locked card
    else {
        purpleCounterX = card.x + counterRadius
        purpleCounterY = card.y + displaySize.value.width / 2
        bloodX = baseBloodX + displaySize.value.height
        bloodY = card.y + displaySize.value.width - counterRadius
        greenCounterY = card.y + counterRadius
        orangeCounterX = card.x + counterRadius
        orangeCounterY = card.y + displaySize.value.width - counterRadius
        ashHeapX = card.x + ashHeapInset
        ashHeapY = card.y + displaySize.value.width - ashHeapInset
        influenceX = card.x + displaySize.value.height / 2
        influenceY = card.y + influenceInset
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
    }
})

/**
 * Move To Ready : button above a vampire influenced up to its capacity. Hovering it
 * previews the landing spot ( ghost card, dashed outline and arrow ).
 */

const READY_PREVIEW_ALPHA = 0.35
const READY_PREVIEW_ARROW_ALPHA = 0.85
const READY_PREVIEW_FADE_IN = 120

const canMoveToReady = computed(
    () => players.isPlayer && card.canMoveToReady() && card.controller == players.selfPlayer,
)

const showMoveToReady = computed(
    () => canMoveToReady.value && !dragAttrs.isDragging && !isTweening.value,
)

// A ripple when the vampire reaches its capacity ( each new key plays it once, reset
// when played ). Not when the card is displayed already full, e.g. on game load.
const moveToReadyRipple = ref(0)
watch(canMoveToReady, (now, before) => {
    if (now && !before) {
        moveToReadyRipple.value++
    }
})

const moveToReadyHovered = ref(false)

// Brings the vampire into the ready region, on the previewed spot
function moveToReady() {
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

function onMoveToReadyOver() {
    moveToReadyHovered.value = true
    onPointerOver()
}

function onMoveToReadyOut() {
    moveToReadyHovered.value = false
    onPointerOut()
}

// Cards of the ready region may have been raised above this card by a hover : the
// preview goes over everything of the play area. Fades in.
watch(readyPreviewContainer, async container => {
    if (!container) {
        return
    }
    container.setAlpha(0)
    await nextTick()
    container.parentContainer?.bringToTop(container)
    container.scene?.tweens.add({
        targets: container,
        alpha: 1,
        duration: READY_PREVIEW_FADE_IN,
        ease: 'Quad.out',
    })
})

const readyPreview = computed(() => {
    const ready = card.controller.ready
    const previewScale = getCardScale(RegionCategory.Table, ready)
    const { halfWidth, halfHeight } = cardHalfExtents(card, previewScale)
    const spot = findReadySpot(card, ready)
    const center = { x: spot.x + halfWidth, y: spot.y + halfHeight }

    // From the top of the button to the edge of the ghost card, so the arrow head shows.
    // No arrow when the button sits inside the ghost card.
    const from = {
        x: overlays.value.moveToReady.x,
        y: overlays.value.moveToReady.y - (INFLUENCE_BUTTON_HEIGHT / 2) * scale.value,
    }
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

/**
 * Markers position
 */

const markersPosition = computed(() => {
    if (!image.value) {
        return { x: 0, y: 0 }
    }
    if (card.isLocked) {
        return {
            x: cardAttrs.value.x,
            y: cardAttrs.value.y + displaySize.value.width / 2,
        }
    } else {
        return {
            x: cardAttrs.value.x,
            y: cardAttrs.value.y + displaySize.value.height / 2,
        }
    }
})

function getMarkerPosition(index: number): Point2D {
    return rotateAroundCardCenter({
        x: markersPosition.value.x,
        y: markersPosition.value.y + (MARKER_HEIGHT + MARKER_MARGIN_TOP) * index + MARKERS_CARD_GAP,
    })
}

/**
 * Outline on pointer over / selection area
 */

const {
    showOverlayButtons,
    isUnderSelectionArea,
    onPointerOver: outlineOver,
    onPointerOut: outlineOut,
    getCardOutlineColor,
} = useCardOutline(
    toRef(() => card),
    image,
    true,
)

function onPointerOver() {
    outlineOver()
    bringToTop()
}

function onPointerOut() {
    outlineOut()

    // Restack every card of this play area in a predictable order :
    // lower y = lower, then lower x = lower.
    // Non-minion cards first, then minions, so minions always stay on top.
    const stackedCards = [...card.region.cards].sort(
        (c1, c2) => c1.y - c2.y || c1.x - c2.x || c1.oid.localeCompare(c2.oid),
    )
    const nonMinions = stackedCards.filter(c => !c.isMinion())
    const minions = stackedCards.filter(c => c.isMinion())
    for (const stackedCard of [...nonMinions, ...minions]) {
        gameBus.cardsInGame[stackedCard.oid]?.bringToTop()
    }

    // Without hover, the selected card's buttons must not sink under its neighbours
    if (gameBus.touchInput) {
        for (const selectedCard of gameBus.selectedCardsInGame) {
            selectedCard.bringToTop()
        }
    }
}

/**
 * Select/Deselect on simple click
 * Lock on double click
 * Context Menu on right click
 */

const { onPointerDown } = useCardClick(
    toRef(() => card),
    true,
)

/**
 * Dispatch Drag/Drop events to other cards, for group dragging
 */

function dispatchDragEvent(
    eventName: 'onDragStart' | 'onDrag' | 'onDragEnd' | 'onDrop',
    pointer: Pointer,
    dragX?: number,
    dragY?: number,
) {
    const event = {
        originCard: card,
        pointer,
        dragX,
        dragY,
        originDragAttrs: dragAttrs,
    }

    // Put this card first.
    // For drag, this will compute this card position first,
    // so the other cards can position themselves depending on this card.
    const cardsInGame = [
        cardInGame,
        ...gameBus.selectedCardsInGame.filter(c => c.cardOid !== card.oid),
        ...gameBus.indirectSelectedCardsInGame.filter(c => c.cardOid !== card.oid),
    ]

    // For non-drag events, sort the cards by x/y, depending on the direction of the drag,
    // so a card at an old position won't be shifted by Card.setCoordinates()
    if (eventName != 'onDrag') {
        cardsInGame.sort((c1, c2) => {
            const _dragX = dragAttrs.x - card.x
            const _dragY = dragAttrs.y - card.y

            const card1 = gameState.cards[c1.cardOid]
            const card2 = gameState.cards[c2.cardOid]

            // Compare X positions based on drag direction
            // If dragging right (_dragX > 0), prioritize cards on the right (higher x)
            // If dragging left (_dragX < 0), prioritize cards on the left (lower x)
            const xDelta = (card2.x - card1.x) * (_dragX >= 0 ? 1 : -1)

            // Compare Y positions based on drag direction
            // If dragging down (_dragY > 0), prioritize cards at the bottom (higher y)
            // If dragging up (_dragY < 0), prioritize cards at the top (lower y)
            const yDelta = (card2.y - card1.y) * (_dragY >= 0 ? 1 : -1)

            // Prioritize Y axis first, then X axis
            return yDelta * 10000 + xDelta
        })
    }

    for (const cardInGame of cardsInGame) {
        cardInGame[eventName](event)
        cardInGame.bringToTop()
    }

    // End by a bringToTop the direct recipient of the event,
    // so he's the one entirely visible
    bringToTop()
}

function dispatchDragStart(pointer: Pointer) {
    dispatchDragEvent('onDragStart', pointer)
}

function dispatchDrag(pointer: Pointer, dragX: number, dragY: number) {
    dispatchDragEvent('onDrag', pointer, dragX, dragY)
}

function dispatchDragEnd(pointer: Pointer) {
    dispatchDragEvent('onDragEnd', pointer)
}

function dispatchDrop(pointer: Pointer) {
    dispatchDragEvent('onDrop', pointer)
}

/**
 * Drag'n'Drop
 */

const dragDrop = useCardDragDrop(
    toRef(() => card),
    cardAttrs,
    bringToTop,
)

const dragAttrs = dragDrop.dragAttrs

/**
 * Raise the whole source play area above the others for the duration of the drag.
 * The dragged card image stays parented to its source container, and bringToTop()
 * only reorders within a container : it can't lift the card above the drop-highlight
 * Fx of a target region that lives in another (higher) container. Temporarily moving
 * the source container to the top of the scene display list fixes that, and we restore
 * its exact original position on drag end so the natural stacking is preserved.
 */
let raisedContainer: GameObjects.Container | null = null
let raisedContainerIndex = 0

function raiseSourceContainer() {
    const container = image.value?.parentContainer
    const list = container?.displayList
    if (!container || !list) {
        return
    }
    raisedContainer = container
    raisedContainerIndex = list.getIndex(container)
    list.bringToTop(container)
}

function restoreSourceContainer() {
    const list = raisedContainer?.displayList
    if (raisedContainer && list) {
        // Clamp : moveTo() throws on an out-of-bounds index, and the list may have
        // shrunk during the drag (e.g. an arrow or player area was removed).
        const index = Math.min(raisedContainerIndex, list.length - 1)
        list.moveTo(raisedContainer, index)
    }
    raisedContainer = null
}

function onDragStart(event: CardDragEvent) {
    dragDrop.onDragStart(event.originCard)
    // Only the drag initiator raises the container ; group members share it,
    // so a single raise (and a single restore) keeps the display list consistent.
    if (card === event.originCard) {
        raiseSourceContainer()
    }
}

function onDrag(event: CardDragEvent) {
    if (event.dragX && event.dragY) {
        dragDrop.onDrag(event.pointer, event.dragX, event.dragY, event.originDragAttrs)
    }
}

function onDragEnd() {
    dragDrop.onDragEnd()
    restoreSourceContainer()
}

function onDrop() {
    dragDrop.onDrop()
}

/**
 * World position ( for arrows )
 */

function getWorldPosition() {
    if (!image.value || !image.value.parentContainer) {
        return null
    }

    return image.value.parentContainer
        .getWorldTransformMatrix()
        .transformPoint(cardAttrs.value.x, cardAttrs.value.y)
}

/**
 * Register onto the gameBus
 */

const cardInGame = {
    cardOid: card.oid,
    getWorldPosition,
    bringToTop,
    isUnderSelectionArea,
    onDragStart,
    onDrag,
    onDragEnd,
    onDrop,
}
onMounted(() => {
    gameBus.cardsInGame[card.oid] = cardInGame
})
onBeforeUnmount(() => {
    delete gameBus.cardsInGame[card.oid]
})
</script>
