<template>
    <CentralPanel
        class="combat-infos"
        :title="round == null ? title : undefined"
    >
        <!-- The round and the step, always in the same corners -->
        <div
            v-if="round != null"
            class="combat-header"
        >
            <span class="combat-round">{{ t('engine.combat.round', { round }) }}</span>
            <!-- Keyed by the step, so each new step flashes again -->
            <span
                v-if="step"
                :key="step"
                class="combat-step"
                >{{ step }}</span
            >
        </div>
        <div
            v-if="sides.length > 0"
            class="combat-sides"
        >
            <template
                v-for="(side, i) in sides"
                :key="i"
            >
                <!-- Between the two sides : they stand close together or far apart -->
                <span
                    v-if="i == 1"
                    class="combat-range"
                    :class="range"
                >
                    <template v-if="range">
                        <span class="combat-range-line">
                            <Icon :name="range == 'close' ? 'combat-close' : 'combat-long'" />
                        </span>
                        <span class="combat-range-name">{{ rangeName }}</span>
                    </template>
                </span>
                <div
                    class="combat-side"
                    :class="{ own: side.own, opponent: involved && !side.own }"
                    @mouseenter="hoverEngineCard(side.card)"
                    @mouseleave="hoverEngineCard(null)"
                >
                    <span class="combat-name">{{ side.name }}</span>
                    <span
                        v-if="side.strike"
                        class="combat-strike"
                        >{{ side.strike }}</span
                    >
                    <span
                        v-else
                        class="combat-choosing"
                        >{{ t('engine.combat.choosing') }}</span
                    >
                    <span
                        v-if="side.second"
                        class="combat-second"
                        @mouseenter="hoverEngineCard(side.secondCard)"
                        @mouseleave="hoverEngineCard(side.card)"
                    >
                        {{ t('engine.combat.beside', { name: side.second }) }}
                        <span
                            v-if="side.secondStrike"
                            class="combat-strike"
                            >{{ side.secondStrike }}</span
                        >
                        <span
                            v-else
                            class="combat-choosing"
                            >{{ t('engine.combat.choosing') }}</span
                        >
                    </span>
                    <span
                        v-if="side.maneuvers > 0 || side.presses > 0"
                        class="combat-banked"
                    >
                        {{ banked(side) }}
                    </span>
                </div>
            </template>
        </div>

        <slot />
    </CentralPanel>
</template>

<script setup lang="ts">
/**
 * The combat of the central box : the two sides, each with its strike (or that it is still
 * choosing), the maneuvers and presses it banked. What the player can do goes in the slot.
 *
 * It only displays what it is given, so it is not tied to the engine.
 */
import { t } from '@/client/i18n/index.ts'
import { computed } from 'vue'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import Icon from '@/client/ui/components/Icon.vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import type { Card } from '@/shared/model/Card.ts'

interface CombatSide {
    name: string
    // For the close-up on hover
    card?: Card
    own: boolean
    strike?: string
    second?: string
    secondCard?: Card
    secondStrike?: string
    maneuvers: number
    presses: number
}

const props = defineProps<{
    // Instead of the round, when there is none ( no combat yet )
    title?: string
    // Top-left corner
    round?: number
    // Top-right corner
    step?: string | null
    sides: CombatSide[]
    // Null while it is not determined
    range: 'close' | 'long' | null
    // The local player is one of the minions : the other side's strike is highlighted
    involved: boolean
}>()

const rangeName = computed(() =>
    props.range == 'close' ? t('engine.ranges.close')
    : props.range == 'long' ? t('engine.ranges.long')
    : '',
)

function banked(side: CombatSide): string {
    const parts = []
    if (side.maneuvers > 0) {
        parts.push(t('engine.combat.maneuvers', { count: side.maneuvers }))
    }
    if (side.presses > 0) {
        parts.push(t('engine.combat.presses', { count: side.presses }))
    }
    return parts.join(', ')
}
</script>

<style lang="scss">
.central-panel.combat-infos {
    gap: 6px;

    .combat-header {
        align-self: stretch;
        // The round on the left, the step in the middle
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 12px;
        // Kept when there is no step yet, so the box does not change height
        min-height: 26px;
        font-size: 14px;
        font-weight: bold;

        .combat-round {
            grid-column: 1;
            color: var(--ui-panel-text-muted);
        }

        // The step stands out : the engine passes the steps nobody has a decision on, so it
        // changes fast. Each new one flashes
        .combat-step {
            grid-column: 2;
            padding: 2px 10px;
            border: 1px solid var(--ui-highlight-border);
            background: color-mix(in srgb, var(--ui-highlight-border) 20%, transparent);
            color: var(--ui-panel-text);
            font-size: 15px;
            animation: combat-step-flash 0.9s ease-out;
        }
    }

    @keyframes combat-step-flash {
        from {
            background: var(--ui-highlight-border);
            color: var(--ui-panel-bg);
        }
    }

    .combat-sides {
        align-self: stretch;
        display: flex;
        justify-content: center;
        align-items: stretch;
        font-size: 14px;
    }

    // The space between the sides : narrow at close range, wide at long range, the sides
    // moving closer or apart when it changes
    .combat-range {
        flex: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 36px;
        color: var(--ui-panel-text-muted);
        transition: width 0.4s ease;

        &.close {
            width: 60px;
        }

        &.long {
            width: 140px;
        }

        .combat-range-name {
            font-size: 12px;
            white-space: nowrap;
        }

        // The distance, as a line on each side of the icon at long range
        .combat-range-line {
            align-self: stretch;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 4px;

            &::before,
            &::after {
                content: '';
                flex: 0 0 0;
                border-top: dashed 1px transparent;
                transition:
                    flex-grow 0.4s ease,
                    border-color 0.4s ease;
            }
        }

        &.long .combat-range-line::before,
        &.long .combat-range-line::after {
            flex-grow: 1;
            border-color: var(--ui-divider);
        }
    }

    .combat-side {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 0;
        // Narrow enough for the range to show
        flex: 0 1 170px;
        padding: 3px 8px;
        border: 1px solid var(--ui-divider);

        .combat-name {
            font-weight: bold;
        }

        .combat-choosing {
            font-style: italic;
            opacity: 0.7;
        }

        .combat-banked,
        .combat-second {
            font-size: 12px;
        }
    }
}
</style>
