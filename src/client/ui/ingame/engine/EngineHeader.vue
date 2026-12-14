<template>
    <div class="engine-header">
        <span
            class="engine-header-state"
            :class="{ yours: !!engine.pending && !engine.rejoining }"
        >
            {{ stateText }}
        </span>

        <span
            v-if="!gameState.turnPhase"
            class="engine-header-over"
        >
            {{ t('engine.gameOver') }}
        </span>

        <span
            v-if="bleed !== null && !engine.result"
            class="engine-header-chip engine-header-bleed"
        >
            {{ t('engine.header.bleed', { amount: bleed }) }}
        </span>

        <span
            v-if="engine.transfers !== null"
            class="engine-header-chip engine-header-bleed"
        >
            {{ t('engine.header.transfersLeft', { count: engine.transfers }) }}
        </span>

        <span
            v-if="mustHunt"
            class="engine-header-chip engine-header-bleed shrinkable"
        >
            {{ mustHunt }}
        </span>

        <span
            v-if="engine.notice"
            class="engine-header-chip engine-header-notice shrinkable"
        >
            {{ translate(engine.notice) }}
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { currentLanguage, t, translate } from '@/client/i18n/index.ts'
import { engineWindowIsTurnPhase, engineWindowName } from '@/client/engine/labels.ts'
import { engineCard } from '@/client/engine/session.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'

const gameState = useGameStateStore()
const engine = useEngineStore()

const bleed = computed(() => engine.bleed)

// The phase track above already shows a turn phase : only a window inside it is named
const stateText = computed(() => {
    if (engine.rejoining) {
        return t('engine.header.rejoining')
    }
    const pending = engine.pending
    if (pending) {
        return engineWindowIsTurnPhase(pending.window) ?
                t('engine.header.yourDecisionNow')
            :   t('engine.header.yourDecision', { window: engineWindowName(pending.window) })
    }
    return engine.status ? translate(engine.status) : ''
})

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
// The decision line of the top area : what is asked, and the figures that matter for it
.engine-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    // Takes the room left between the controls on both sides
    flex: 1;
    min-width: 0;
    padding: 0 0.5rem;
    font-size: 13px;

    .engine-header-state {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--ui-panel-text);

        &.yours {
            font-weight: bold;
        }
    }

    .engine-header-over,
    .engine-header-chip {
        flex: 0 0 auto;
        padding: 2px 8px;
        background: var(--ui-current-bg);
        color: var(--ui-contrast-text);
        font-weight: bold;
        white-space: nowrap;
    }

    .engine-header-bleed {
        font-size: 15px;
    }

    .engine-header-notice {
        background: var(--ui-button-danger-bg);
        font-size: 12px;
        font-weight: normal;
    }

    // A long list of names or a long notice gives way
    .shrinkable {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
}
</style>
