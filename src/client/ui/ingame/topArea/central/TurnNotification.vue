<template>
    <div class="turn-notification">
        <span class="turn-notification-label">{{
            t('turnNotification.turn', { number: gameState.turnNumber })
        }}</span>
        <span
            class="inline-player-name turn-notification-player"
            :style="playerTagStyle(gameState.activePlayer)"
        >
            {{ gameState.activePlayer?.name }}
        </span>
    </div>
</template>

<script setup lang="ts">
import { useGameStateStore } from '@/client/store/gameState.ts'
import { t } from '@/client/i18n/index.ts'
import { playerTagStyle } from '@/client/colors.ts'

const gameState = useGameStateStore()
</script>

<style lang="scss">
.turn-notification {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 1.5rem;
    padding: 1rem 1.5rem;
    // Flat, square panel like the rest of the in-game UI ( no glow, no rounded corners )
    border: solid 2px var(--ui-highlight-border);
    background: light-dark(rgba($pearl-grey, 0.85), $dusk-grey-3);
    font-size: 26px;
    font-weight: bold;
    color: var(--ui-panel-text);
    white-space: nowrap;
    animation: TurnNotificationAppear 0.5s ease-out;

    .turn-notification-label {
        text-transform: uppercase;
        letter-spacing: 1px;
    }

    .turn-notification-player {
        font-size: 22px;
        padding: 2px 10px;
        animation: TurnNotificationPulse 1s ease-in-out infinite;
    }
}

@keyframes TurnNotificationAppear {
    0% {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.7);
    }
    60% {
        transform: translate(-50%, -50%) scale(1.08);
    }
    100% {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1);
    }
}

@keyframes TurnNotificationPulse {
    0%,
    100% {
        transform: scale(1);
    }
    50% {
        transform: scale(1.08);
    }
}
</style>
