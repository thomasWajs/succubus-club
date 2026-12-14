<template>
    <span
        class="engine-status"
        :class="`is-${state}`"
        :style="{ '--engine-status-color': glowColor }"
        role="status"
        :title="title"
        :aria-label="title"
    >
        <template v-if="state == 'busy'">
            <span class="engine-status-dot" />
            <span class="engine-status-dot" />
            <span class="engine-status-dot" />
        </template>
        <!-- The pause sign : the game waits on purpose, nothing is asked of the user but to go on -->
        <template v-else-if="state == 'paused'">
            <span class="engine-status-bar" />
            <span class="engine-status-bar" />
        </template>
        <span
            v-else
            class="engine-status-spot"
        />
    </span>
</template>

<script setup lang="ts">
/**
 * Who the engine game waits for, in a spot of the turn controls : three dots that wave while the
 * bots decide ( something is going on, but nothing is fetched, so no spinner ), a lit spot when the
 * decision is the user's ( in the glow color of the cards, which says "act here" ), a pause sign when
 * the game waits for them to go on ( they asked it to ), a hollow spot when nothing runs ( game over,
 * stopped, connection lost ).
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { colorCss, Colors } from '@/client/colors.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import { engineHeldPending } from '@/client/engine/heldPending.ts'
import { useEngineStore } from '@/client/store/engine.ts'

type EngineStatusState = 'busy' | 'decision' | 'paused' | 'stopped'

const TITLES: Record<EngineStatusState, I18NMessageId> = {
    busy: 'engine.status.busy',
    decision: 'engine.status.decision',
    paused: 'engine.status.paused',
    stopped: 'engine.status.stopped',
}

const engine = useEngineStore()

const state = computed((): EngineStatusState => {
    if (engine.failure || engine.rejoining || engine.result) {
        return 'stopped'
    }
    if (engine.holding) {
        return 'paused'
    }
    // The decision just answered counts for a moment more : the spot does not blink between two
    return engineHeldPending() ? 'decision' : 'busy'
})

const title = computed(() => t(TITLES[state.value]))

const glowColor = colorCss(Colors.CARD_GLOW.color)
</script>

<style lang="scss">
.engine-status {
    // The room of the dots, so the spot does not change the row when it changes
    width: 22px;
    height: 22px;
    flex: 0 0 auto;
    @include flex-center;
    gap: 3px;
    cursor: help;
    align-self: center;

    .engine-status-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: var(--ui-label-text);
        animation: EngineStatusWave 1.2s ease-in-out infinite;

        &:nth-child(2) {
            animation-delay: 0.15s;
        }

        &:nth-child(3) {
            animation-delay: 0.3s;
        }
    }

    .engine-status-spot {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        box-sizing: border-box;
    }

    // The glow of the cards that can act : the user is asked to decide. It breathes, very slightly
    &.is-decision .engine-status-spot {
        background: var(--engine-status-color);
        animation: EngineStatusBreath 2s ease-in-out infinite;
    }

    // Two bars, still, in the accent color : not the glow, which would ask for a decision
    .engine-status-bar {
        width: 3px;
        height: 12px;
        background: var(--ui-accent-text);
    }

    &.is-stopped .engine-status-spot {
        border: solid 2px var(--ui-label-text);
        opacity: 0.6;
    }
}

// The spot swells a little with its halo, the rhythm of the haze of the decision boxes
@keyframes EngineStatusBreath {
    0%,
    100% {
        box-shadow: 0 0 4px 1px color-mix(in srgb, var(--engine-status-color) 50%, transparent);
    }
    50% {
        box-shadow: 0 0 8px 2px color-mix(in srgb, var(--engine-status-color) 70%, transparent);
    }
}

// One dot after the other rises and fades back
@keyframes EngineStatusWave {
    0%,
    60%,
    100% {
        transform: translateY(0);
        opacity: 0.4;
    }
    30% {
        transform: translateY(-4px);
        opacity: 1;
    }
}
</style>
