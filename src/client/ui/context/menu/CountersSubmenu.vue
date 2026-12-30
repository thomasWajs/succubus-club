<template>
    <template v-if="menuCard?.isIn.controlled">
        <CommandStepperRow
            :label="t('contextMenu.counterColor.green')"
            :value="menuCard.greenCounter"
            :gain="commands.GainGreenCounter"
            :burn="commands.BurnGreenCounter"
            :color="GREEN_COUNTER_FILL_COLOR"
        />

        <CommandStepperRow
            :label="t('contextMenu.counterColor.orange')"
            :value="menuCard.orangeCounter"
            :gain="commands.GainOrangeCounter"
            :burn="commands.BurnOrangeCounter"
            :color="ORANGE_COUNTER_FILL_COLOR"
        />

        <CommandStepperRow
            :label="t('contextMenu.counterColor.purple')"
            :value="menuCard.purpleCounter"
            :gain="commands.GainPurpleCounter"
            :burn="commands.BurnPurpleCounter"
            :color="PURPLE_COUNTER_FILL_COLOR"
        />
    </template>
</template>

<script setup lang="ts">
/**
 * One stepper per counter color. Each row takes the color of its counter on the cards.
 */
import { computed } from 'vue'
import {
    GREEN_COUNTER_FILL_COLOR,
    ORANGE_COUNTER_FILL_COLOR,
    PURPLE_COUNTER_FILL_COLOR,
} from '@/shared/const/game.ts'
import CommandStepperRow from '@/client/ui/context/menu/CommandStepperRow.vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { t } from '@/client/i18n/index.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'

const gameBus = useGameBusStore()
const commands = useCommands()
const menuCard = computed(() => gameBus.contextMenu.card)
</script>
