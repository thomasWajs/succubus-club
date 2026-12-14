<template>
    <CentralPanel
        v-for="figure in figures"
        :key="figure.key"
        class="engine-figure"
        :class="figure.key"
    >
        <template v-if="figure.count !== undefined">
            <span class="engine-figure-line">{{ figure.text }}</span>
            <!-- One pip per transfer, filled while it is left : the line says it too -->
            <span
                class="engine-pips"
                aria-hidden="true"
            >
                <span
                    v-for="n in figure.total"
                    :key="n"
                    class="engine-pip"
                    :class="{ spent: n > figure.count }"
                />
            </span>
        </template>
        <template v-else>
            {{ figure.text }}
        </template>
    </CentralPanel>
</template>

<script setup lang="ts">
/**
 * The figures that matter for the decision under way, above its choices : the transfers left in
 * the influence phase ( a big number, and a pip for each transfer ), the minions that have to hunt
 * first ( a line of text ).
 */
import { computed } from 'vue'
import { currentLanguage, t } from '@/client/i18n/index.ts'
import { engineCard } from '@/client/engine/session.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'

const engine = useEngineStore()

// The minions that must hunt before anything else : the minion phase offers no pass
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
    return t('engine.figures.mustHunt', { minions, count: names.size })
})

interface Figure {
    key: string
    text: string
    // A counted figure : what is left, out of how many
    count?: number
    total?: number
}

const figures = computed<Figure[]>(() => [
    ...(engine.transfers !== null ?
        [
            {
                key: 'transfers',
                text: t('engine.figures.transfersLeft', { count: engine.transfers }),
                count: engine.transfers,
                total: Math.max(engine.transfersTotal ?? 0, engine.transfers),
            },
        ]
    :   []),
    ...(mustHunt.value ? [{ key: 'must-hunt', text: mustHunt.value }] : []),
])
</script>

<style lang="scss">
// A figure is a line, held to its text : it takes little of the box's height
.central-panel.engine-figure {
    padding: 0.75rem 0;
    font-size: 14px;
    font-weight: bold;
    text-align: center;

    // The red accent on its left : the minions have to hunt, nothing else is allowed
    &.must-hunt {
        border-left: solid 4px var(--ui-danger-text);
    }

    // A counted figure : what is left in a line, and under it a pip for each
    &.transfers {
        gap: 0.5rem;

        .engine-figure-line {
            font-size: 20px;
        }

        .engine-pips {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 6px;
        }

        .engine-pip {
            box-sizing: border-box;
            width: 16px;
            height: 16px;
            background: var(--ui-current-marker);
            border: solid 1px var(--ui-current-marker);
            border-radius: 50%;

            &.spent {
                background: transparent;
            }
        }
    }
}
</style>
