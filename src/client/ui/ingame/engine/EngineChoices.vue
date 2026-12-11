<template>
    <template v-if="pending">
        <CentralPanel
            v-if="allocation"
            class="engine-choices"
            :title="t('engine.windows.referendumTerms')"
        >
            <div
                v-if="pending.prompt"
                class="engine-choices-prompt"
            >
                <EngineText :text="pending.prompt" />
            </div>
            <div class="engine-choices-hint">
                {{
                    allocation.min_nonzero > 1 ?
                        t('engine.choices.allocateAmong', {
                            count: allocation.points,
                            min: allocation.min_nonzero,
                        })
                    :   t('engine.choices.allocate', { count: allocation.points })
                }}
            </div>
            <div
                v-for="(recipient, i) in allocation.recipients"
                :key="i"
                class="engine-choices-row"
                @mouseenter="hoverRecipient(i)"
                @mouseleave="hoverEngineCard(null)"
            >
                <span class="engine-choices-name">{{ recipientName(recipient.to) }}</span>
                <button
                    class="game-button small"
                    :disabled="amounts[i] == 0"
                    @click="amounts[i]--"
                >
                    −
                </button>
                <strong class="engine-choices-amount">{{ amounts[i] }}</strong>
                <button
                    class="game-button small"
                    :disabled="left == 0 || amounts[i] >= (recipient.cap ?? Infinity)"
                    @click="amounts[i]++"
                >
                    +
                </button>
            </div>
            <button
                class="game-button"
                :disabled="!!allocationProblem"
                @click="allocate()"
            >
                {{ allocationProblem || t('engine.choices.allocateButton') }}
            </button>
        </CentralPanel>

        <CentralPanel
            v-if="pending.votes || methuselahVotes.length > 0"
            class="engine-choices"
        >
            <div
                v-if="pending.votes"
                class="engine-choices-buttons"
            >
                <button
                    v-if="pending.votes.favor > 0"
                    class="game-button"
                    @click="engineVoteAll(true)"
                >
                    {{ t('engine.choices.allVotesFor', { votes: pending.votes.favor }) }}
                </button>
                <button
                    v-if="pending.votes.against > 0"
                    class="game-button"
                    @click="engineVoteAll(false)"
                >
                    {{ t('engine.choices.allVotesAgainst', { votes: pending.votes.against }) }}
                </button>
            </div>
            <div
                v-if="methuselahVotes.length > 0"
                class="engine-choices-buttons"
            >
                <button
                    v-for="option in methuselahVotes"
                    :key="option.index"
                    class="game-button"
                    @click="choose(option)"
                >
                    <EngineText
                        :text="option.text ?? ''"
                        plain
                    />
                </button>
            </div>
            <div
                v-if="pending.votes"
                class="engine-choices-hint"
            >
                {{ t('engine.choices.playCardsFirst') }}
            </div>
        </CentralPanel>

        <CentralPanel
            v-if="xValues.length > 0"
            class="engine-choices"
            :title="pending.prompt ? engineWindowName(pending.window) : t('engine.choices.chooseX')"
        >
            <div
                v-if="pending.prompt"
                class="engine-choices-prompt"
            >
                <EngineText :text="pending.prompt" />
            </div>
            <div class="engine-choices-row">
                <button
                    class="game-button small"
                    :disabled="xAt == 0"
                    @click="xAt--"
                >
                    −
                </button>
                <strong class="engine-choices-amount">{{ xValues[xAt]?.amount }}</strong>
                <button
                    class="game-button small"
                    :disabled="xAt >= xValues.length - 1"
                    @click="xAt++"
                >
                    +
                </button>
                <button
                    class="game-button"
                    @click="choose(xValues[xAt])"
                >
                    <EngineText
                        :text="xValues[xAt]?.text ?? ''"
                        plain
                    />
                </button>
            </div>
        </CentralPanel>

        <CentralPanel
            v-if="combatOptions.length > 0 || pending.combat"
            class="engine-choices"
            :title="combatTitle"
        >
            <div
                v-if="pending.combat && pending.combat.sides.length > 0"
                class="engine-combat-sides"
            >
                <div
                    v-for="(side, i) in pending.combat.sides"
                    :key="i"
                    class="engine-combat-side"
                    :class="{ own: side.own, opponent: pending.combat.involved && !side.own }"
                >
                    <span class="engine-combat-name">{{ side.name }}</span>
                    <span
                        v-if="side.strike"
                        class="engine-combat-strike"
                        >{{ side.strike }}</span
                    >
                    <span
                        v-else
                        class="engine-combat-choosing"
                        >{{ t('engine.combat.choosing') }}</span
                    >
                    <span
                        v-if="side.second"
                        class="engine-combat-second"
                    >
                        {{ t('engine.combat.beside', { name: side.second }) }}
                        <span
                            v-if="side.secondStrike"
                            class="engine-combat-strike"
                            >{{ side.secondStrike }}</span
                        >
                        <span
                            v-else
                            class="engine-combat-choosing"
                            >{{ t('engine.combat.choosing') }}</span
                        >
                    </span>
                    <span
                        v-if="side.maneuvers > 0 || side.presses > 0"
                        class="engine-combat-banked"
                    >
                        {{ banked(side) }}
                    </span>
                </div>
            </div>
            <div class="engine-choices-buttons">
                <button
                    v-for="option in combatOptions"
                    :key="option.index"
                    class="game-button"
                    @click="choose(option)"
                    @mouseenter="hoverEngineCard(engineOptionCards(option)[0])"
                    @mouseleave="hoverEngineCard(null)"
                >
                    <EngineText
                        :text="option.text ?? ''"
                        plain
                    />
                </button>
                <button
                    v-for="choice in pending.combat ? cards : []"
                    :key="choice.key"
                    class="game-button"
                    @click="stage(choice)"
                    @mouseenter="hoverEngineCard(choice.card)"
                    @mouseleave="hoverEngineCard(null)"
                >
                    <EngineText
                        :text="choice.label"
                        plain
                    />
                </button>
            </div>
            <div
                v-if="pending.combat && cards.length > 0"
                class="engine-choices-hint"
            >
                {{ t('engine.choices.strikeHint') }}
            </div>
        </CentralPanel>

        <CentralPanel
            v-if="!pending.combat && cards.length > 0"
            class="engine-choices"
            :title="engineWindowName(pending.window)"
        >
            <div class="engine-choices-buttons">
                <button
                    v-for="choice in cards"
                    :key="choice.key"
                    class="game-button small"
                    @click="stage(choice)"
                    @mouseenter="hoverEngineCard(choice.card)"
                    @mouseleave="hoverEngineCard(null)"
                >
                    <EngineText
                        :text="choice.label"
                        plain
                    />
                </button>
            </div>
        </CentralPanel>

        <CentralPanel
            v-if="leftovers.length > 0"
            class="engine-choices"
            :title="engineWindowName(pending.window)"
        >
            <div
                v-if="pending.prompt"
                class="engine-choices-prompt"
            >
                <EngineText :text="pending.prompt" />
            </div>
            <EngineNameCard
                v-for="option in namings"
                :key="option.index"
                :option="option"
            />
            <div class="engine-choices-buttons">
                <button
                    v-for="option in buttons"
                    :key="option.index"
                    class="game-button small"
                    @click="choose(option)"
                    @mouseenter="hoverEngineCard(engineOptionCards(option)[0])"
                    @mouseleave="hoverEngineCard(null)"
                >
                    <EngineText
                        :text="option.text ?? ''"
                        plain
                    />
                </button>
            </div>
        </CentralPanel>
    </template>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { engineWindowName } from '@/client/engine/labels.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import EngineNameCard from '@/client/ui/ingame/engine/EngineNameCard.vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineCombatSideView, EngineStagingChoice } from '@/client/engine/types.ts'
import {
    engineAllocate,
    engineChooseOption,
    engineOptionCards,
    engineTarget,
    engineVoteAll,
} from '@/client/engine/session.ts'
import {
    engineCardChoices,
    engineCombatOptions as combatOf,
    engineLeftoverOptions,
    engineMethuselahVoteOptions,
    engineNarrowStaging,
    engineXOptions,
} from '@/client/engine/interaction.ts'
import type { OptionView, Target } from '@/client/engine/api.ts'
import { Card } from '@/shared/model/Card.ts'

const engine = useEngineStore()

const pending = computed(() => engine.pending)
const leftovers = engineLeftoverOptions
const namings = computed(() => leftovers.value.filter(option => option.kind == 'name_card'))
const buttons = computed(() => leftovers.value.filter(option => option.kind != 'name_card'))
const methuselahVotes = engineMethuselahVoteOptions

const allocation = computed(() => pending.value?.allocation)
const amounts = ref<number[]>([])
watch(
    allocation,
    current => {
        amounts.value = current?.recipients.map(() => 0) ?? []
    },
    { immediate: true },
)
const left = computed(
    () => (allocation.value?.points ?? 0) - amounts.value.reduce((sum, n) => sum + n, 0),
)
const allocationProblem = computed(() => {
    const current = allocation.value
    if (!current) {
        return ''
    }
    if (left.value > 0) {
        return t('engine.choices.pointsLeft', { count: left.value })
    }
    const given = amounts.value.filter(n => n > 0).length
    if (given < current.min_nonzero) {
        return t('engine.choices.pointsMin', { min: current.min_nonzero })
    }
    return ''
})

function allocate() {
    if (!allocationProblem.value) {
        hoverEngineCard(null)
        engineAllocate([...amounts.value])
    }
}

function recipientName(to: Target): string {
    const target = engineTarget(to)
    return target instanceof Card ? target.displayName : (target?.name ?? '')
}

function hoverRecipient(i: number) {
    const to = engineTarget(allocation.value?.recipients[i].to)
    hoverEngineCard(to instanceof Card ? to : null)
}

const xValues = computed(() => engineXOptions(pending.value?.options ?? []))
const xAt = ref(0)
watch(xValues, () => (xAt.value = 0))

const combatOptions = computed(() => combatOf(pending.value?.options ?? []))

function banked(side: EngineCombatSideView): string {
    const parts = []
    if (side.maneuvers > 0) {
        parts.push(t('engine.combat.maneuvers', { count: side.maneuvers }))
    }
    if (side.presses > 0) {
        parts.push(t('engine.combat.presses', { count: side.presses }))
    }
    return parts.join(', ')
}

function rangeName(range: string): string {
    return (
        range == 'close' ? t('engine.ranges.close')
        : range == 'long' ? t('engine.ranges.long')
        : t('engine.ranges.unknown')
    )
}

const combatTitle = computed(() => {
    const combat = pending.value?.combat
    return combat ?
            t('engine.choices.combatTitle', {
                first: combat.minions[0],
                second: combat.minions[1],
                round: combat.round,
                range: rangeName(combat.range),
            })
        :   t('engine.choices.afterBlock')
})

const cards = computed(() => engineCardChoices(pending.value?.options ?? []))

function stage(choice: EngineStagingChoice) {
    hoverEngineCard(null)
    engineNarrowStaging(choice.options)
}

function choose(option: OptionView) {
    hoverEngineCard(null)
    engineChooseOption(option.index)
}
</script>

<style lang="scss">
.central-panel.engine-choices {
    gap: 6px;

    .engine-choices-prompt {
        font-size: 15px;
        font-weight: bold;
        text-align: center;
    }

    .engine-choices-hint {
        font-size: 14px;
    }

    .engine-choices-row {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .engine-choices-name {
        min-width: 8rem;
    }

    .engine-choices-amount {
        min-width: 1.5em;
        text-align: center;
    }

    .engine-combat-sides {
        align-self: stretch;
        display: flex;
        justify-content: center;
        gap: 12px;
        font-size: 14px;
    }

    .engine-combat-side {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 0;
        flex: 1 1 0;
        padding: 3px 8px;
        border: 1px solid var(--ui-divider);

        .engine-combat-name {
            font-weight: bold;
        }

        .engine-combat-choosing {
            font-style: italic;
            opacity: 0.7;
        }

        .engine-combat-banked,
        .engine-combat-second {
            font-size: 12px;
        }

        &.opponent .engine-combat-strike {
            font-size: 16px;
            font-weight: bold;
            color: var(--ui-danger-text);
        }
    }

    .engine-choices-buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
}
</style>
