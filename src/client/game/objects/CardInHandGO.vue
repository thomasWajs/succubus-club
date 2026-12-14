<template>
    <Image
        ref="image"
        :key="key + 'image'"
        :origin="0"
        :x="dragAttrs.isDragging ? dragAttrs.x : cardAttrs.x"
        :y="dragAttrs.isDragging ? dragAttrs.y : cardAttrs.y"
        :texture="displayedTexture.textureName"
        :frame="displayedTexture.frameName"
        :alpha="dragAttrs.isDragging ? CARD_DRAGGING_ALPHA : 1"
        :tint="
            engineDimmedInHand && !dragAttrs.isDragging ?
                Colors.ENGINE_DIMMED_TINT.color
            :   Colors.WHITE.color
        "
        :scale="dragAttrs.isDragging ? dragAttrs.cardScale : cardAttrs.scale"
        @create="onImageCreate"
        @pointerover="onPointerOverHand"
        @pointerout="onPointerOutHand"
        @pointerdown="onPointerDown"
        @dragstart="onDragStartFromHand"
        @drag="onDrag"
        @dragend="onDragEndFromHand"
        @drop="onDrop"
    >
        <!-- Glow effect -->
        <FxGlow
            v-if="showGlowEffect"
            :key="glowColor"
            :color="glowColor"
            :outerStrength="DEFAULT_GLOW_OUTER_STRENGTH * strengthFactor"
            :innerStrength="DEFAULT_GLOW_INNER_STRENGTH"
            v-bind="glowShape"
        />
    </Image>

    <Rectangle
        ref="cardOutline"
        :key="key + 'cardOutline'"
        :visible="!dragAttrs.isDragging && !!outline.color"
        :origin="0"
        :x="cardAttrs.x"
        :y="cardAttrs.y"
        :width="image ? image.displayWidth : 0"
        :height="image ? image.displayHeight : 0"
        :lineWidth="outline.thickness"
        :strokeColor="outline.color"
    />

    <!-- Hovered buttons -->
    <template v-if="showOverlayButtons && !dragAttrs.isDragging && canPlay">
        <!-- Play -->
        <ButtonGO
            ref="playButton"
            name="playButton"
            :x="overlays.play.x"
            :y="overlays.play.y"
            :width="60"
            :height="25"
            :text="t('hand.play')"
            @pointerover="onPointerOver"
            @pointerout="onPointerOut"
            @click="overlayClick(playCardFromHand)"
        />
    </template>

    <!-- Discard -->
    <ButtonGO
        v-if="
            ((showOverlayButtons && canDiscard) || engineOffered.burnForVote) &&
            !dragAttrs.isDragging
        "
        ref="discardButton"
        name="discardButton"
        :x="overlays.ashHeap.x"
        :y="overlays.ashHeap.y"
        :width="ASH_HEAP_BUTTON_SIZE"
        :height="ASH_HEAP_BUTTON_SIZE"
        icon="burn"
        :iconColor="Colors.BURN_ICON"
        :borderColor="engineOffered.burnForVote ? Colors.CARD_GLOW : undefined"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @click="overlayClick(commands.MoveToAshHeap.cardAction)"
    />

    <!-- Move to Bottom of Library -->
    <ButtonGO
        v-if="
            ((showOverlayButtons && canMoveToBottom) || engineOffered.bottom) &&
            !dragAttrs.isDragging
        "
        ref="moveToBottomButton"
        name="moveToBottomButton"
        :x="overlays.moveToBottom.x"
        :y="overlays.moveToBottom.y"
        :width="MOVE_TO_BOTTOM_BUTTON_WIDTH"
        :height="MOVE_TO_BOTTOM_BUTTON_HEIGHT"
        :text="t('hand.toBottom')"
        :textStyle="{ fontSize: '12px' }"
        :borderColor="engineOffered.bottom ? Colors.CARD_GLOW : undefined"
        @pointerover="onPointerOver"
        @pointerout="onPointerOut"
        @click="overlayClick(commands.MoveToLibBottom.cardAction)"
    />
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { computed, onBeforeUnmount, onMounted, ref, toRef } from 'vue'
import { GameObjects, Geom, Input } from 'phaser'
import { FxGlow, Image, Rectangle, refObj } from 'phavuer'

import { Colors } from '@/client/colors.ts'
import {
    CARD_DRAGGING_ALPHA,
    CARD_HEIGHT,
    CARD_IN_HAND_SCALE,
    CARD_WIDTH,
    DEFAULT_GLOW_INNER_STRENGTH,
    DEFAULT_GLOW_OUTER_STRENGTH,
    HAND_WIDTH,
    OVERLAY_BUTTON_EDGE_GAP,
    OVERLAY_BUTTON_SIZE,
} from '@/shared/const/game.ts'
import { Card, LibraryCard } from '@/shared/model/Card.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import { CardAttrs, PhaserDataKey, RegionCategory } from '@/client/game/types.ts'
import { useCardDragDrop } from '@/client/game/composables/useCardDragDrop.ts'
import { useSelection } from '@/client/game/composables/useSelection.ts'
import ButtonGO from '@/client/game/objects/ButtonGO.vue'
import { useCardClick } from '@/client/game/composables/useCardClick.ts'
import { useCardOutline } from '@/client/game/composables/useCardOutline.ts'
import {
    dilateRectangle,
    getCardScale,
    getScreenBounds,
    getWorldPoint,
    reorderCardIndex,
} from '@/client/game/utils.ts'
import { declareActionCardFromHand, playCard } from '@/client/game/declaration.ts'
import { selfCanPlay } from '@/client/state/self.ts'
import { useCardTexture } from '@/client/game/composables/useCardTexture.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { useCardGlow } from '@/client/game/composables/useCardGlow.ts'
import { engineDimmed } from '@/client/engine/interaction.ts'
import { engineHandOffers } from '@/client/engine/session.ts'
import { engineCanDiscard, engineCanMoveToBottom, engineCanPlay } from '@/client/engine/dispatch.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'

const { card, handWidth, handCenterX, interactive } = defineProps<{
    card: LibraryCard
    handWidth: number
    // Where the cards are centered, in the hand : its middle unless something takes room on a side
    handCenterX?: number
    interactive: boolean
}>()

const players = usePlayersStore()
const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const commands = useCommands()
const { glowInHandEnabled } = useUIFeatures()
const { showGlow, glowColor, strengthFactor, glowShape } = useCardGlow(
    () => card,
    () => glowInHandEnabled.value && selfCanPlay(card),
)
const { primedMinion } = useSelection(() => gameBus.selectedCards)
const { displayedTexture } = useCardTexture(card)
const image = refObj<GameObjects.Image>()
const cardOutline = refObj<GameObjects.Rectangle>()
const playButton = ref<typeof ButtonGO>()
const discardButton = ref<typeof ButtonGO>()
const moveToBottomButton = ref<typeof ButtonGO>()

const key = computed(() => `hand${card.oid.toString()}`)

const cardAttrs = computed((): CardAttrs => {
    const category = RegionCategory.Hand
    const hand = card.region
    let x = 0

    if (hand) {
        const { index: cardIndex, length: handLength } = reorderCardIndex(
            hand.indexOf(card),
            hand.length,
            interactive ? gameBus.handDropGapPosition : null,
            interactive ? gameBus.draggedHandCardPosition : null,
        )

        const maxSpacing = CARD_WIDTH * CARD_IN_HAND_SCALE + 10
        const spacing = Math.min(
            (handWidth - CARD_WIDTH * CARD_IN_HAND_SCALE) / (handLength - 1),
            maxSpacing,
        )
        const totalWidth = spacing * (handLength - 1) + CARD_WIDTH * CARD_IN_HAND_SCALE
        // In the standard full-width 2p game, right-align cards to sit under the right play area.
        // For Puppeteer hand sections (narrower width), always center.
        // Centered on the table while they fit there, pushed aside by what limits the hand otherwise
        const offsetX =
            handWidth === HAND_WIDTH && players.is2pGame ?
                handWidth - totalWidth
            :   Math.min(
                    Math.max(0, (handCenterX ?? handWidth / 2) - totalWidth / 2),
                    Math.max(0, handWidth - totalWidth),
                )
        x = offsetX + spacing * cardIndex
    }

    return { category, x, y: 0, rotation: 0, scale: getCardScale(category) }
})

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

function bringToTop(withOutline = false) {
    if (!image.value) {
        return
    }

    const container = image.value.parentContainer
    container.bringToTop(image.value)
    if (withOutline && cardOutline.value) {
        container.bringToTop(cardOutline.value)
    }
    playButton.value?.bringToTop()
    discardButton.value?.bringToTop()
    moveToBottomButton.value?.bringToTop()
}

/**
 * Overlay ( counters & buttons )
 */

const ASH_HEAP_BUTTON_SIZE = OVERLAY_BUTTON_SIZE * 1.4

const MOVE_TO_BOTTOM_BUTTON_WIDTH = 80
const MOVE_TO_BOTTOM_BUTTON_HEIGHT = 25

const overlays = computed(() => {
    // Distance from the card edges to the ash heap button center : the button sits in the corner
    const ashHeapInset = ASH_HEAP_BUTTON_SIZE / 2 + OVERLAY_BUTTON_EDGE_GAP
    const leftEdge = cardAttrs.value.x
    const rightEdge = cardAttrs.value.x + CARD_WIDTH * CARD_IN_HAND_SCALE
    const bottomEdge = cardAttrs.value.y + CARD_HEIGHT * CARD_IN_HAND_SCALE

    return {
        play: {
            x: rightEdge - 32,
            y: cardAttrs.value.y + 15,
        },
        ashHeap: {
            x: rightEdge - ashHeapInset,
            y: bottomEdge - ashHeapInset,
        },
        // Bottom left corner, same gap to the edges as the ash heap button
        moveToBottom: {
            x: leftEdge + MOVE_TO_BOTTOM_BUTTON_WIDTH / 2 + OVERLAY_BUTTON_EDGE_GAP,
            y: bottomEdge - MOVE_TO_BOTTOM_BUTTON_HEIGHT / 2 - OVERLAY_BUTTON_EDGE_GAP,
        },
    }
})

function overlayClick(command: (card: Card) => void) {
    if (!gameBus.declaringTargetOrigin) {
        command(card)
    }
}

function playCardFromHand(card: Card) {
    const minion = primedMinion.value
    if (minion && card instanceof LibraryCard && card.isType.anyAction) {
        declareActionCardFromHand(minion, card)
        return
    }
    playCard({ card, byMinion: gameState.action?.minionAction.actingMinion })
}

/**
 * Outline and bring to top on pointer over / selection area
 */

const { showOverlayButtons, onPointerOver, onPointerOut, outline } = useCardOutline(
    toRef(() => card),
    image,
    false,
)

function onPointerOverHand() {
    onPointerOver()
    bringToTop(true)
}

function onPointerOutHand() {
    onPointerOut()
    emit('resetVisibility')
}

/**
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

function onDragStartFromHand() {
    if (!players.selfPlayer) {
        return
    }
    if (interactive) {
        gameBus.draggedHandCardPosition = players.selfPlayer.hand.indexOf(card)
    }
    onDragStart()
}

/**
 * Card Dropiing
 */

// Margin (px) around the hand area within which a drop is still considered "in hand".
// A drop must land beyond this margin from the hand edge to play the card, so releasing
// just outside the hand keeps the card in hand.
const HAND_DROP_PLAY_MARGIN = 30

function getHandWorldBounds(): Geom.Rectangle | null {
    const boundaries = image.value?.parentContainer.list.find(
        (obj): obj is GameObjects.Rectangle =>
            obj instanceof GameObjects.Rectangle &&
            obj.getData(PhaserDataKey.CardRegionOid) === card.region.oid,
    )
    return boundaries ? boundaries.getBounds() : null
}

function onDragEndFromHand(
    pointer: Input.Pointer,
    _dragX: number,
    _dragY: number,
    dropped: boolean,
) {
    gameBus.draggedHandCardPosition = null
    onDragEnd()

    // Dropped outside of any drop zone : play the card instead of leaving it in hand,
    // unless the drop landed too close to the hand area (likely an accidental drag).
    if (!dropped) {
        const handBounds = getHandWorldBounds()
        const dropPoint = getWorldPoint(pointer.x, pointer.y)

        if (
            handBounds &&
            !dilateRectangle(handBounds, HAND_DROP_PLAY_MARGIN).contains(dropPoint.x, dropPoint.y)
        ) {
            playCardFromHand(card)
        }
    }
}

/**
 * Glow effect on usable card, depending on the phase of the turn.
 */

const showGlowEffect = computed(() => !dragAttrs.isDragging && showGlow.value)

/**
 * Engine
 */

const engineOffered = computed(() => engineHandOffers(card))

// A card the engine does not offer steps back, unless it has a button of its own ( burn, To Bottom,
// discard : in the discard phase any card of the hand can go, none glows, none steps back )
const engineDimmedInHand = computed(
    () =>
        engineDimmed(card) &&
        !engineOffered.value.burnForVote &&
        !engineOffered.value.bottom &&
        !engineOffered.value.discard,
)

// A button is there only when the engine would take its move ( the Play one with the same minion
// as the click's )
const canPlay = computed(() => {
    if (!gameState.isEngine) {
        return true
    }
    const minion = primedMinion.value
    return engineCanPlay(card, minion && card.isType.anyAction ? minion : undefined)
})

const canDiscard = computed(() => !gameState.isEngine || engineCanDiscard(card))

const canMoveToBottom = computed(() => !gameState.isEngine || engineCanMoveToBottom(card))

/**
 * Where the card is on the screen, for what is shown from it ( the engine's choices )
 */

function getBounds() {
    return image.value ? getScreenBounds(image.value) : null
}

onMounted(() => {
    gameBus.handCardsBounds[card.oid] = getBounds
})
onBeforeUnmount(() => {
    // The card may already be drawn again by a new component ( its index in the hand changed )
    if (gameBus.handCardsBounds[card.oid] === getBounds) {
        delete gameBus.handCardsBounds[card.oid]
    }
})

/**
 * Expose/Emit
 */

const emit = defineEmits(['resetVisibility'])

defineExpose({
    bringToTop,
    cardAttrs,
    card,
})
</script>
