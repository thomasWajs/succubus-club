<template>
    <div class="engine-header">
        <span
            v-if="!gameState.turnPhase"
            class="engine-header-over"
        >
            Game over
        </span>

        <span
            v-if="bleed !== null && !engine.result"
            class="engine-header-bleed"
        >
            Bleed {{ bleed }}
        </span>

        <span
            v-if="engine.transfers !== null"
            class="engine-header-bleed"
        >
            {{ engine.transfers }} {{ engine.transfers == 1 ? 'transfer' : 'transfers' }} left
        </span>

        <span
            v-if="mustHunt"
            class="engine-header-bleed"
        >
            {{ mustHunt }}
        </span>

        <span
            v-if="engine.notice"
            class="engine-header-notice"
        >
            {{ engine.notice }}
        </span>

        <span
            class="engine-header-state"
            :class="{ yours: !!engine.pending && !engine.rejoining }"
        >
            {{
                engine.rejoining ? 'Connection lost : joining the game again…'
                : engine.pending ? `Your decision : ${windowName(engine.pending.window)}`
                : engine.status
            }}
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { windowName } from '@/client/engine/labels.ts'
import { engineCard } from '@/client/engine/driver.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'

const gameState = useGameStateStore()
const engine = useEngineStore()

const bleed = computed(() => engine.bleed)

const mustHunt = computed(() => {
    const pending = engine.pending
    if (pending?.window != 'minion_phase' || pending.options.some(o => o.kind == 'pass')) {
        return null
    }
    const names = new Set(
        pending.options
            .filter(o => o.kind == 'take_action' && o.action == 'hunt')
            .map(o => engineCard(o.actor)?.name)
            .filter(name => !!name),
    )
    return names.size > 0 ? `${[...names].join(' and ')} must hunt first` : null
})
</script>

<style lang="scss">
.engine-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    align-self: stretch;
    min-height: 24px;
    font-size: 13px;

    .engine-header-over {
        padding: 2px 8px;
        background: var(--ui-current-bg);
        color: var(--ui-contrast-text);
        font-weight: bold;
        white-space: nowrap;
    }

    .engine-header-bleed {
        padding: 2px 8px;
        background: var(--ui-current-bg);
        color: var(--ui-contrast-text);
        font-weight: bold;
        font-size: 15px;
        white-space: nowrap;
    }

    .engine-header-notice {
        padding: 2px 8px;
        background: var(--ui-button-danger-bg);
        color: var(--ui-contrast-text);
        font-size: 12px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .engine-header-state {
        margin-left: auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--ui-panel-text);

        &.yours {
            font-weight: bold;
        }
    }
}
</style>
