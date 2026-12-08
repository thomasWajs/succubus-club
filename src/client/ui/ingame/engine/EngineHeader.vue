<template>
    <div class="engine-header">
        <span
            v-if="!gameState.turnPhase"
            class="engine-header-over"
        >
            {{ t('engine.gameOver') }}
        </span>

        <span
            v-if="bleed !== null && !engine.result"
            class="engine-header-bleed"
        >
            {{ t('engine.header.bleed', { amount: bleed }) }}
        </span>

        <span
            v-if="engine.transfers !== null"
            class="engine-header-bleed"
        >
            {{ t('engine.header.transfersLeft', { count: engine.transfers }) }}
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
            {{ translate(engine.notice) }}
        </span>

        <span
            class="engine-header-state"
            :class="{ yours: !!engine.pending && !engine.rejoining }"
        >
            {{
                engine.rejoining ? t('engine.header.rejoining')
                : engine.pending ?
                    t('engine.header.yourDecision', {
                        window: engineWindowName(engine.pending.window),
                    })
                : engine.status ? translate(engine.status)
                : ''
            }}
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { currentLanguage, t, translate } from '@/client/i18n/index.ts'
import { engineWindowName } from '@/client/engine/labels.ts'
import { engineCard } from '@/client/engine/session.ts'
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
            .flatMap(o => engineCard(o.actor)?.displayName ?? []),
    )
    if (names.size == 0) {
        return null
    }
    const minions = new Intl.ListFormat(currentLanguage(), { type: 'conjunction' }).format(names)
    return t('engine.header.mustHunt', { minions, count: names.size })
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
