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
            v-for="option in engineActionButtons"
            :key="option.index"
            class="game-button"
            @click="engineChooseOption(option.index)"
        >
            <EngineText
                :text="option.text ?? ''"
                plain
            />
        </button>
    </div>
</template>

<script setup lang="ts">
import { playerNameRgba } from '@/client/colors.ts'
import { t } from '@/client/i18n/index.ts'
import { engineChooseOption } from '@/client/engine/session.ts'
import { engineActionButtons } from '@/client/engine/interaction.ts'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import { Player } from '@/shared/model/Player.ts'

defineProps<{
    impulsePlayer: Player
}>()
</script>
