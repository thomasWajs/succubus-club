<template>
    <template v-if="show">
        <!-- Burn Blood, left of the blood counter -->
        <ButtonGO
            v-if="showBurnBlood"
            ref="burnBloodButton"
            name="burnBloodButton"
            :x="positions.burnBlood.x"
            :y="positions.burnBlood.y"
            :width="OVERLAY_BUTTON_SIZE"
            :height="OVERLAY_BUTTON_SIZE"
            :scale="scale"
            :rotation="rotation"
            text="-"
            @pointerover="emit('pointerover', $event)"
            @pointerout="emit('pointerout', $event)"
            @click="onClick($event, commands.BurnBlood.cardAction)"
        />

        <!-- Gain Blood, right of it -->
        <ButtonGO
            v-if="showGainBlood"
            ref="gainBloodButton"
            name="gainBloodButton"
            :x="positions.gainBlood.x"
            :y="positions.gainBlood.y"
            :width="OVERLAY_BUTTON_SIZE"
            :height="OVERLAY_BUTTON_SIZE"
            :scale="scale"
            :rotation="rotation"
            text="+"
            @pointerover="emit('pointerover', $event)"
            @pointerout="emit('pointerout', $event)"
            @click="onClick($event, commands.GainBlood.cardAction)"
        />

        <!-- Ash Heap : not with the rules engine, a card in play is burned by its own choice -->
        <ButtonGO
            v-if="card.isIn.controlled && !card.isMinion() && !gameState.isEngine"
            ref="ashHeapButton"
            name="ashHeapButton"
            :x="positions.ashHeap.x"
            :y="positions.ashHeap.y"
            :width="ASH_HEAP_BUTTON_SIZE"
            :height="ASH_HEAP_BUTTON_SIZE"
            :scale="scale"
            :rotation="rotation"
            icon="burn"
            :iconColor="Colors.BURN_ICON"
            @pointerover="emit('pointerover', $event)"
            @pointerout="emit('pointerout', $event)"
            @click="onClick($event, commands.MoveToAshHeap.cardAction)"
        />

        <!-- Influence -->
        <ButtonGO
            v-if="canInfluence"
            ref="influenceButton"
            name="influenceButton"
            :x="positions.influence.x"
            :y="positions.influence.y"
            :width="INFLUENCE_BUTTON_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="rotation"
            :text="t('hoverButtons.influence')"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            @pointerover="emit('pointerover', $event)"
            @pointerout="emit('pointerout', $event)"
            @click="onClick($event, commands.Influence.cardAction)"
        />

        <!-- Retro : the inverse of Influence, left of its button -->
        <ButtonGO
            v-if="canRetro"
            ref="retroButton"
            name="retroButton"
            :x="positions.retro.x"
            :y="positions.retro.y"
            :width="INFLUENCE_BUTTON_WIDTH"
            :height="INFLUENCE_BUTTON_HEIGHT"
            :scale="scale"
            :rotation="rotation"
            :text="t('hoverButtons.retro')"
            :textStyle="INFLUENCE_BUTTON_TEXT_STYLE"
            @pointerover="emit('pointerover', $event)"
            @pointerout="emit('pointerout', $event)"
            @click="onClick($event, commands.Retro.cardAction)"
        />
    </template>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { computed, ref } from 'vue'
import Phaser from 'phaser'
import { Colors } from '@/client/colors.ts'
import { OVERLAY_BUTTON_SIZE } from '@/shared/const/game.ts'
import { Card } from '@/shared/model/Card.ts'
import { Point2D } from '@/shared/types/model.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import {
    ASH_HEAP_BUTTON_SIZE,
    INFLUENCE_BUTTON_HEIGHT,
    INFLUENCE_BUTTON_TEXT_STYLE,
    INFLUENCE_BUTTON_WIDTH,
} from '@/client/game/composables/useCardOverlays.ts'
import ButtonGO from '@/client/game/objects/ButtonGO.vue'
import Pointer = Phaser.Input.Pointer

// The buttons of a hovered card in play : change blood, ash heap, influence and retro
const {
    card,
    scale = 1,
    rotation = 0,
} = defineProps<{
    card: Card
    // The button centers ( see useCardOverlays )
    positions: Record<'burnBlood' | 'gainBlood' | 'ashHeap' | 'influence' | 'retro', Point2D>
    show: boolean
    // Beside the blood counter
    showBurnBlood: boolean
    showGainBlood: boolean
    scale?: number
    rotation?: number
}>()

const emit = defineEmits<{
    (e: 'pointerover', pointer: Pointer): void
    (e: 'pointerout', pointer: Pointer): void
    // While declaring a target, a click on a button stands for a click on the card
    (e: 'pointerdown', pointer: Pointer): void
}>()

const players = usePlayersStore()
const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const commands = useCommands()

const burnBloodButton = ref<typeof ButtonGO>()
const gainBloodButton = ref<typeof ButtonGO>()
const ashHeapButton = ref<typeof ButtonGO>()
const influenceButton = ref<typeof ButtonGO>()
const retroButton = ref<typeof ButtonGO>()

const canInfluence = computed(() => card.canBeInfluenced() && card.controller == players.selfPlayer)
const canRetro = computed(() => canInfluence.value && card.blood > 0)

function onClick(pointer: Pointer, command: (card: Card) => void) {
    if (gameBus.declaringTargetOrigin) {
        emit('pointerdown', pointer)
    } else {
        command(card)
    }
}

function bringToTop() {
    for (const button of [
        burnBloodButton,
        gainBloodButton,
        ashHeapButton,
        influenceButton,
        retroButton,
    ]) {
        button.value?.bringToTop()
    }
}

defineExpose({
    bringToTop,
})
</script>
