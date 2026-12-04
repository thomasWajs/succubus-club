<template>
    <!--
    Keeps the impulse-decision classes so the action panel's styling applies
    the same as for the bot impulse sequencing.
    -->
    <div class="impulse-decision">
        <span class="impulse-player">
            {{ t('actionInfos.impulse') }}
            <strong :style="{ color: playerNameRgba(impulsePlayer) }">
                {{ impulsePlayer.shortName }}
            </strong>
        </span>

        <button
            v-for="option in actionButtons"
            :key="option.index"
            class="game-button"
            @click="chooseEngineOption(option.index)"
        >
            {{ option.text }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { playerNameRgba } from '@/client/colors.ts'
import { t } from '@/client/i18n/index.ts'
import { chooseEngineOption } from '@/client/engine/driver.ts'
import { actionButtons } from '@/client/engine/interaction.ts'
import { Player } from '@/shared/model/Player.ts'

defineProps<{
    impulsePlayer: Player
}>()
</script>
