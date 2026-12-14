<template>
    <WieldCardStackActions
        :cardRegion="cardRegion"
        :actionsStyle="actionsStyle"
        :shown="cards.length"
    />

    <CardScrollWindow
        :count="cards.length"
        dropZone
        @create="onCardsPanelCreate"
        @close="close"
    >
        <template #default="{ visibleBounds: bounds, onWheel }">
            <template
                v-for="(card, index) in cards"
                :key="index + cardRegion.name + card.oid"
            >
                <CardInWieldCardStack
                    :card="card"
                    :cardRegion="cardRegion"
                    :displayIndex="index"
                    :reorderable="reorderable"
                    :visibleBounds="bounds"
                    @wheel="onWheel"
                />
            </template>
        </template>
    </CardScrollWindow>
</template>

<script setup lang="ts">
import { WIELD_CARD_DISPLAY_WIDTH, WIELD_X, WIELD_Y } from '@/shared/const/game.ts'
import { useScene } from 'phavuer'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { computed, onMounted, onUnmounted } from 'vue'
import CardInWieldCardStack from '@/client/game/objects/CardInWieldCardStack.vue'
import CardScrollWindow from '@/client/game/objects/CardScrollWindow.vue'
import Phaser, { GameObjects } from 'phaser'
import { getFreeTableUICamera } from '@/client/game/camera.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { selfCanSee, selfSecureName } from '@/client/state/self.ts'
import { engineSearchedRegions } from '@/client/engine/interaction.ts'
import { useWieldLayout, wieldCardX } from '@/client/game/composables/useWieldLayout.ts'
import { dropCoordinates, getWorldPoint } from '@/client/game/utils.ts'
import { PhaserDataKey, RegionCategory } from '@/client/game/types.ts'
import WieldCardStackActions from '@/client/ui/ingame/WieldCardStackActions.vue'
import Pointer = Phaser.Input.Pointer

const { cardRegion } = defineProps<{
    cardRegion: AnyCardRegion
}>()

const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const scene = useScene()
const { width, height, actionsStyle } = useWieldLayout()

/** Do some reset when the panel is opened */

onMounted(() => {
    // Reset search string
    gameBus.wieldCardStack.searchString = ''
    // Reset selected cards
    gameBus.selectedCards = []
})

function close() {
    gameBus.wieldCardStack.show = false
    gameBus.wieldCardStack.cardRegion = null
    gameBus.wieldCardStack.searchString = ''
}

/**
 * Get cards, optionally filtered by the search term
 */

// A zone the engine game searches now : its candidates are the cards the user sees, the rest of
// the zone is backs that say nothing
const engineSearched = computed(() =>
    engineSearchedRegions.value.some(region => region.oid == cardRegion.oid),
)

const cards = computed(() => {
    let cards = cardRegion.cards
    if (engineSearched.value) {
        cards = cards.filter(card => selfCanSee(card))
    }
    if (gameBus.wieldCardStack.searchString) {
        cards = cards.filter(card =>
            selfSecureName(card)
                .toLowerCase()
                .includes(gameBus.wieldCardStack.searchString.toLowerCase()),
        )
    }
    return cards
})

// A row of the whole zone, in its order : a card can be dragged to another place in it. A filtered
// row has gaps from the zone's order, it only shows
const reorderable = computed(() => !engineSearched.value && !gameBus.wieldCardStack.searchString)

/**
 * The row is a drop zone of the region
 */

let cardsPanel: GameObjects.Container | undefined

function onCardsPanelCreate(created: GameObjects.Container) {
    cardsPanel = created
    cardsPanel.setData(PhaserDataKey.CardRegionOid, cardRegion.oid)
    cardsPanel.setData(PhaserDataKey.RegionCategory, RegionCategory.WieldCardStack)
}

/**
 * Handle reordering for cards in the wield card stack
 */

const stackBounds = new Phaser.Geom.Rectangle(WIELD_X, WIELD_Y, width, height)
// Free Table : this panel lives in the pinned Container, rendered through
// the UI camera, not the main one - pointer <-> world conversions must go
// through that same camera, or they resolve against the wrong ( panned/
// zoomed ) view. See camera.ts's getFreeTableUICamera().
const stackCamera = gameState.isFreeTable ? getFreeTableUICamera() : undefined

function onStackDragStart() {
    gameBus.stackDropGapPosition = null
}

function onStackDrag(pointer: Pointer) {
    gameBus.stackDropGapPosition = null
    // Only compute gap when dragging from within this stack and no filter
    if (!cardsPanel || gameBus.draggedStackCardPosition === null || !reorderable.value) {
        return
    }
    // Reorder only when the pointer is within the wield stack window
    const worldPoint = getWorldPoint(pointer.x, pointer.y, stackCamera)
    if (!stackBounds.contains(worldPoint.x, worldPoint.y)) {
        return
    }
    const coord = dropCoordinates(pointer, cardsPanel, undefined, false, false, stackCamera)
    // The gap is the index of the card the dragged card will be inserted before :
    // it goes right after every card whose middle is left of the pointer.
    gameBus.stackDropGapPosition = 0
    for (let i = 0; i < cardRegion.cards.length; i++) {
        const cardMiddleX = wieldCardX(i) + WIELD_CARD_DISPLAY_WIDTH / 2
        if (cardMiddleX < coord.x) {
            gameBus.stackDropGapPosition = i + 1
        }
    }
}

function onStackDragEnd() {
    gameBus.stackDropGapPosition = null
}

scene.input.on(Phaser.Input.Events.DRAG_START, onStackDragStart)
scene.input.on(Phaser.Input.Events.DRAG, onStackDrag)
scene.input.on(Phaser.Input.Events.DRAG_END, onStackDragEnd)

onUnmounted(() => {
    scene.input.off(Phaser.Input.Events.DRAG_START, onStackDragStart)
    scene.input.off(Phaser.Input.Events.DRAG, onStackDrag)
    scene.input.off(Phaser.Input.Events.DRAG_END, onStackDragEnd)
})
</script>
