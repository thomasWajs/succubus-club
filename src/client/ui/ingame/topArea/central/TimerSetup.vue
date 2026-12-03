<template>
    <CentralPanel>
        <div class="timer-setup">
            <span class="timer-setup-text">{{ t('timerSetup.question') }} </span>
            <button
                class="game-button"
                @click="timer.acceptTimer()"
            >
                {{ t('common.yes') }}
            </button>
            <button
                class="game-button"
                @click="timer.declineTimer()"
            >
                {{ t('common.no') }}
            </button>
        </div>
    </CentralPanel>
</template>

<script setup lang="ts">
import { useGameStateStore } from '@/client/store/gameState.ts'
import { t } from '@/client/i18n/index.ts'
import { useTimer } from '@/shared/state/useTimer.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'

const gameState = useGameStateStore()
const timer = useTimer(gameState.gameId)
</script>

<style lang="scss">
.timer-setup {
    display: flex;
    align-items: center;
    gap: 0.5rem;

    .timer-setup-text {
        font-weight: bold;
        color: var(--ui-panel-text);
    }

    .game-button {
        padding: 0.25rem 1rem;
    }
}
</style>
