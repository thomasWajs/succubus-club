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
            :key="`${glowColor}-${engineActor}`"
            :color="glowColor"
            :outerStrength="glowOuterStrength"
            :innerStrength="DEFAULT_GLOW_INNER_STRENGTH"
            v-bind="glowShape"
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
        :alpha="cardAlpha"
        :tint="cardTint"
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
        :visible="!!outline.color"
        :origin="0.5"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :width="displaySize.width"
        :height="displaySize.height"
        :rotation="cardAttrs.rotation"
        :lineWidth="outline.thickness"
        :strokeColor="outline.color"
        :tween="rotationTween"
    />

    <!-- Blood Counter -->
    <CardCounterGO
        v-if="showBloodCounter"
        ref="bloodCounter"
        :key="key + 'bloodCounter'"
        :x="overlays.blood.x"
        :y="overlays.blood.y"
        :value="card.blood"
        :fillColor="Colors.BLOOD_COUNTER_FILL.color"
        :scale="scale"
        :rotation="ownerFacingRotation"
    />

    <!-- Hovered buttons -->
    <CardHoverButtonsGO
        ref="hoverButtons"
        :key="key + 'hoverButtons'"
        :card="card"
        :positions="overlays"
        :show="showOverlay"
        :showBurnBlood="showBurnBlood"
        :showGainBlood="showGainBlood"
        :scale="scale"
        :rotation="ownerFacingRotation"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @pointerdown="onPointerDown"
    />

    <!-- Move To Ready : button above the card, with its landing preview -->
    <CardMoveToReadyGO
        ref="moveToReady"
        :key="key + 'moveToReady'"
        :card="card"
        :x="overlays.moveToReady.x"
        :y="overlays.moveToReady.y"
        :scale="scale"
        :rotation="ownerFacingRotation"
        :texture="displayedTexture"
        :hidden="dragAttrs.isDragging || isTweening"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @pointerdown="onPointerDown"
    />

    <CardCounterGO
        v-if="card.greenCounter > 0"
        ref="greenCounter"
        :key="key + 'greenCounter'"
        :x="overlays.greenCounters.x"
        :y="overlays.greenCounters.y"
        :value="card.greenCounter"
        :fillColor="Colors.GREEN_COUNTER_FILL.color"
        :scale="scale"
        :rotation="ownerFacingRotation"
    />

    <CardCounterGO
        v-if="card.orangeCounter > 0"
        ref="orangeCounter"
        :key="key + 'orangeCounter'"
        :x="overlays.orangeCounters.x"
        :y="overlays.orangeCounters.y"
        :value="card.orangeCounter"
        :fillColor="Colors.ORANGE_COUNTER_FILL.color"
        :scale="scale"
        :rotation="ownerFacingRotation"
    />

    <CardCounterGO
        v-if="card.purpleCounter > 0"
        ref="purpleCounter"
        :key="key + 'purpleCounter'"
        :x="overlays.purpleCounters.x"
        :y="overlays.purpleCounters.y"
        :value="card.purpleCounter"
        :fillColor="Colors.PURPLE_COUNTER_FILL.color"
        :scale="scale"
        :rotation="ownerFacingRotation"
    />

    <CardMarkersGO
        ref="markers"
        :key="key + 'markers'"
        :markers="card.markers"
        :x="overlays.markers.x"
        :y="overlays.markers.y"
        :pivot="cardAttrs"
        :scale="scale"
        :rotation="ownerFacingRotation"
    />

    <EngineCardChipsGO
        v-if="gameState.isEngine"
        ref="engineChips"
        :key="key + 'engineChips'"
        :card="card"
        :pivot="cardAttrs"
        :scale="scale"
        :rotation="ownerFacingRotation"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
    />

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
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRef, watch, watchEffect } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { FxGlow, Image, Rectangle, refObj } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import {
    CARD_DRAGGING_ALPHA,
    CARD_HEIGHT,
    CARD_IN_PLAY_GLOW_ACTOR_OUTER_STRENGTH,
    CARD_IN_PLAY_GLOW_OUTER_STRENGTH,
    CARD_OUTLINE_THICKNESS,
    CARD_WIDTH,
    DEFAULT_GLOW_INNER_STRENGTH,
} from '@/shared/const/game.ts'
import { Card } from '@/shared/model/Card.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { CardAttrs, CardInGame, PhaserDataKey, RegionCategory } from '@/client/game/types.ts'
import { useCardClick } from '@/client/game/composables/useCardClick.ts'
import { useCardOutline } from '@/client/game/composables/useCardOutline.ts'
import { useCardOverlays } from '@/client/game/composables/useCardOverlays.ts'
import { cardHalfExtents, getCardScale, getRegionScale } from '@/client/game/utils.ts'
import CardCounterGO from '@/client/game/objects/CardCounterGO.vue'
import CardHoverButtonsGO from '@/client/game/objects/CardHoverButtonsGO.vue'
import CardMarkersGO from '@/client/game/objects/CardMarkersGO.vue'
import CardMoveToReadyGO from '@/client/game/objects/CardMoveToReadyGO.vue'
import EngineCardChipsGO from '@/client/game/objects/EngineCardChipsGO.vue'
import { usePlayersStore } from '@/client/state/players.ts'
import { useCardDragDrop } from '@/client/game/composables/useCardDragDrop.ts'
import FxPingCard from './FxPingCard.vue'
import FxCardCost from './FxCardCost.vue'
import { useCardTexture } from '@/client/game/composables/useCardTexture.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useCardGlow } from '@/client/game/composables/useCardGlow.ts'
import { engineDimmed, engineHighlight } from '@/client/engine/interaction.ts'
import { engineCanChangeBlood } from '@/client/engine/session.ts'
import { useEngineStore } from '@/client/store/engine.ts'

const { card, regionName } = defineProps<{
    card: Card
    regionName: string
}>()

const key = computed(() => regionName + card.oid.toString())

const gameState = useGameStateStore()
const players = usePlayersStore()
const gameBus = useGameBusStore()
const { displayedTexture } = useCardTexture(card)
const { glowInPlayEnabled } = useUIFeatures()
const { showGlow, glowColor, strengthFactor, glowShape } = useCardGlow(
    () => card,
    () => glowInPlayEnabled.value && card.isDuringCurrentPhase(),
)

const image = refObj<GameObjects.Image>()
const glowBackdrop = refObj<GameObjects.Image>()
const pingTint = refObj<GameObjects.Image>()
const cardOutline = refObj<GameObjects.Rectangle>()

const bloodCounter = ref<typeof CardCounterGO>()
const greenCounter = ref<typeof CardCounterGO>()
const orangeCounter = ref<typeof CardCounterGO>()
const purpleCounter = ref<typeof CardCounterGO>()
const markers = ref<typeof CardMarkersGO>()
const engineChips = ref<typeof EngineCardChipsGO>()

const hoverButtons = ref<typeof CardHoverButtonsGO>()
const moveToReady = ref<typeof CardMoveToReadyGO>()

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

const showGlowEffect = computed(() => !dragAttrs.isDragging && showGlow.value)

const glowOuterStrength = computed(
    () =>
        (engineActor.value ?
            CARD_IN_PLAY_GLOW_ACTOR_OUTER_STRENGTH
        :   CARD_IN_PLAY_GLOW_OUTER_STRENGTH) * strengthFactor.value,
)

/**
 * Card Alpha
 */

const cardAlpha = computed(() =>
    dragAttrs.isDragging ? CARD_DRAGGING_ALPHA
    : engineCardInLimbo.value && !engineTarget.value ? ENGINE_LIMBO_ALPHA
    : 1,
)

// A card the engine does not offer is darkened ( not while it is dragged )
const cardTint = computed(() =>
    engineDimmed(card) && !dragAttrs.isDragging ?
        Colors.ENGINE_DIMMED_TINT.color
    :   Colors.WHITE.color,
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
    if (pingTint.value) container.bringToTop(pingTint.value)

    for (const counter of [greenCounter, orangeCounter, purpleCounter, bloodCounter]) {
        counter.value?.bringToTop()
    }
    if (cardOutline.value) container.bringToTop(cardOutline.value)
    hoverButtons.value?.bringToTop()
    moveToReady.value?.bringToTop()
    markers.value?.bringToTop()
    engineChips.value?.bringToTop()

    // If the player is ousted, the ousted overlay always takes precedence
    const bringOustedToTop = container.getData(PhaserDataKey.BringOustedToTop)
    bringOustedToTop?.()
}

/**
 * Overlay ( counters & buttons )
 */

const showBloodCounter = computed(
    () => card.blood > 0 || (card.isMinion() && !isTweening.value && !engineCardInLimbo.value),
)

const showOverlay = computed(() => {
    return (
        showOverlayButtons.value &&
        !engineChoosing.value &&
        gameBus.selectedCards.length <= 1 &&
        players.isPlayer &&
        !dragAttrs.isDragging &&
        !isTweening.value
    )
})

// The change blood buttons ( - / + ) beside the counter. With the rules engine, blood is moved by
// its own choices ( a cost, the influence and retro buttons ) : a button is there only for an
// ability moving blood that way on the card
const showBurnBlood = computed(
    () => showBloodCounter.value && (!gameState.isEngine || engineCanChangeBlood(card, -1)),
)
const showGainBlood = computed(
    () => showBloodCounter.value && (!gameState.isEngine || engineCanChangeBlood(card, 1)),
)

const { overlays } = useCardOverlays(
    toRef(() => card),
    cardAttrs,
    displaySize,
    scale,
    ownerFacingRotation,
    computed(() => showOverlay.value && (showBurnBlood.value || showGainBlood.value)),
)

/**
 * Outline on pointer over / selection area
 */

const {
    showOverlayButtons,
    isUnderSelectionArea,
    onPointerOver: outlineOver,
    onPointerOut: outlineOut,
    outline: baseOutline,
} = useCardOutline(
    toRef(() => card),
    image,
    true,
)

const outline = computed(() => {
    if (baseOutline.value.color !== undefined) {
        return baseOutline.value
    } else if (engineCandidate.value) {
        return {
            thickness: 2 * CARD_OUTLINE_THICKNESS,
            color: Colors.CARD_GLOW_CANDIDATE.color,
        }
    } else if (engineTarget.value) {
        return {
            thickness: 2 * CARD_OUTLINE_THICKNESS,
            color: Colors.CARD_GLOW_TARGET.color,
        }
    }
    return {
        thickness: 0,
        color: undefined,
    }
})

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
 * Drag'n'Drop, of this card and of the other selected cards
 */

const {
    dragAttrs,
    dispatchDragStart,
    dispatchDrag,
    dispatchDragEnd,
    dispatchDrop,
    onGroupDragStart,
    onGroupDrag,
    onGroupDragEnd,
    onGroupDrop,
} = useCardDragDrop(
    toRef(() => card),
    cardAttrs,
    bringToTop,
    () => image.value?.parentContainer,
)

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

const cardInGame: CardInGame = {
    cardOid: card.oid,
    getWorldPosition,
    bringToTop,
    isUnderSelectionArea,
    onDragStart: onGroupDragStart,
    onDrag: onGroupDrag,
    onDragEnd: onGroupDragEnd,
    onDrop: onGroupDrop,
}
onMounted(() => {
    gameBus.cardsInGame[card.oid] = cardInGame
})
onBeforeUnmount(() => {
    delete gameBus.cardsInGame[card.oid]
})

/**
 * Engine
 */

const ENGINE_CANDIDATE_HIT_PADDING = 6
const ENGINE_LIMBO_ALPHA = 0.6

const engineCardInLimbo = computed(
    () => gameState.isEngine && useEngineStore().limbo.includes(card.oid),
)

const engineCandidate = computed(() => engineHighlight(card) == 'candidate')
const engineActor = computed(() => engineHighlight(card) == 'actor')
// A card being played that a card of the hand can cancel : seen as clearly as can be
const engineTarget = computed(() => engineHighlight(card) == 'target')
const engineChoosing = computed(() => {
    const highlight = engineHighlight(card)
    return highlight == 'candidate' || highlight == 'staged'
})

// Runs after the image took its texture and scale, which Phaser does not report: the card turned
// face up or down ( the frame changes, and Phaser resets the hit area's size, not its origin )
// or resized ( the padding is in screen pixels )
watchEffect(
    () => {
        const img = image.value
        if (!img?.input || !gameState.isEngine) {
            return
        }
        const { textureName, frameName } = displayedTexture.value
        const pad =
            engineCandidate.value ?
                ENGINE_CANDIDATE_HIT_PADDING / Math.abs(cardScale.value ?? img.scaleX)
            :   0
        const hitArea = img.input.hitArea as Phaser.Geom.Rectangle
        const frame = img.scene.textures.getFrame(textureName, frameName ?? undefined) ?? img.frame
        hitArea.setTo(-pad, -pad, frame.width + 2 * pad, frame.height + 2 * pad)
    },
    { flush: 'post' },
)
</script>
