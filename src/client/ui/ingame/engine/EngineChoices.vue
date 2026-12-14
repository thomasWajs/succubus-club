<template>
    <!-- One decision, one panel : what the engine asks, whatever the kinds of its options -->
    <EngineChoicesSection
        v-if="pending && shown"
        :class="{ 'is-held': !engine.pending }"
        :embedded="embedded"
        :title="engineWindowName(pending.window)"
    >
        <div
            v-if="pending.prompt && asks"
            class="engine-choices-prompt"
        >
            <EngineText :text="pending.prompt" />
        </div>

        <template v-if="allocation">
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
        </template>

        <div
            v-if="xValues.length > 0"
            class="engine-choices-row"
        >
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
            <EngineButton
                :text="xValues[xAt] ? engineOptionText(xValues[xAt]) : ''"
                @click="choose(xValues[xAt])"
                @mouseenter="hoverX"
                @mouseleave="hoverEngineCard(null)"
            />
        </div>

        <!-- The cards or players to pick among : they glow on the table too -->
        <div
            v-if="shownPicks.length > 0"
            class="engine-choices-hint"
        >
            {{ t('engine.staging.pickOrChoose') }}
        </div>

        <EngineNameCard
            v-for="option in namings"
            :key="option.index"
            :option="option"
        />

        <EngineButtons>
            <EngineButton
                v-for="option in methuselahVotes"
                :key="option.index"
                :text="engineOptionText(option)"
                @click="choose(option)"
            />
            <EngineButton
                v-for="option in shownPicks"
                :key="option.index"
                class="small"
                :text="engineOptionText(option)"
                @click="choose(option)"
                @mouseenter="hoverEngineCard(engineOptionCards(option)[0])"
                @mouseleave="hoverEngineCard(null)"
            />
            <EngineButton
                v-for="choice in shownCards"
                :key="choice.key"
                class="small"
                :text="choice.label"
                @click="stage(choice, $event)"
                @mouseenter="hoverEngineCard(choice.card)"
                @mouseleave="hoverEngineCard(null)"
            />
            <EngineButton
                v-if="offersPaths"
                class="small"
                :text="t('engine.declinePaths')"
                :title="t('engine.declinePathsTitle')"
                @click="declinePaths"
            />
            <EngineButton
                v-for="option in buttons"
                :key="option.index"
                class="small"
                :text="engineOptionText(option)"
                @click="choose(option)"
                @mouseenter="hoverEngineCard(engineOptionCards(option)[0])"
                @mouseleave="hoverEngineCard(null)"
            />

            <EngineOrPass
                v-if="orPass"
                :option="orPass"
                :alone="!hasChoices"
            />
        </EngineButtons>
    </EngineChoicesSection>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { engineOptionText, engineWindowName } from '@/client/engine/labels.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import { engineShownPending } from '@/client/engine/heldPending.ts'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import EngineButton from '@/client/ui/ingame/engine/EngineButton.vue'
import EngineButtons from '@/client/ui/ingame/engine/EngineButtons.vue'
import EngineNameCard from '@/client/ui/ingame/engine/EngineNameCard.vue'
import EngineOrPass from '@/client/ui/ingame/engine/EngineOrPass.vue'
import EngineChoicesSection from '@/client/ui/ingame/engine/EngineChoicesSection.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineStagingChoice } from '@/client/engine/types.ts'
import {
    engineAllocate,
    engineChooseOption,
    engineDeclinePaths,
    engineOptionCards,
    engineTarget,
} from '@/client/engine/session.ts'
import {
    engineCardChoices,
    engineChoicesPlace,
    engineCombatMoves,
    engineLeftoverOptions,
    engineMethuselahVoteOptions,
    engineNarrowStaging,
    enginePlainPass,
    engineSourceOf,
    engineStaging,
    engineXOptions,
    isPick,
} from '@/client/engine/interaction.ts'
import type { OptionView, Target } from '@/client/engine/api.ts'
import { Card } from '@/shared/model/Card.ts'

defineProps<{
    // Inside the panel of an action, a combat or a referendum, instead of panels of their own
    embedded?: boolean
}>()

const engine = useEngineStore()

// The decision just answered stays up between two transfers ( engineShownPending ), the panel
// would flash otherwise : while there is no pending decision it can't be clicked ( is-held )
const pending = computed(() => engineShownPending())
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

function hoverX() {
    const option = xValues.value[xAt.value]
    hoverEngineCard(option ? engineOptionCards(option)[0] : null)
}

const cards = computed(() => engineCardChoices(pending.value?.options ?? []))
const picks = computed(() => pending.value?.options.filter(isPick) ?? [])

// The picks wait while a choice is staged ( it is the one answered ) ; in a combat, the combat's
// own panel lists the cards
const shownPicks = computed(() => (engineStaging.value ? [] : picks.value))
const shownCards = computed(() => (pending.value?.combat ? [] : cards.value))

// What the prompt asks about : a number, points to give, a pick, a button. Not the votes or the
// cards alone, which the panel around them already explains
const asks = computed(
    () =>
        !!allocation.value ||
        xValues.value.length > 0 ||
        shownPicks.value.length > 0 ||
        leftovers.value.length > 0,
)

// The panel's own contents, and the votes the referendum's panel lists beside them
const hasChoices = computed(
    () =>
        asks.value ||
        methuselahVotes.value.length > 0 ||
        shownCards.value.length > 0 ||
        (engineChoicesPlace.value == 'referendum' && !!pending.value?.votes),
)

// A block may be attempted : the minions that can block have their buttons on the table, and not
// blocking is a pass the player would not think of, so it is always in the panel
const mayBlock = computed(() => !!pending.value?.decline)

const shown = computed(() => hasChoices.value || mayBlock.value)

// Passing is one of the choices : at the end of their buttons, where the player is looking, not
// only in the fixed button at the top of the screen. The combat's panel holds it at the end of its
// own moves, when it lists some.
const orPass = computed(() =>
    shown.value && !engineCombatMoves.value ? enginePlainPass.value : undefined,
)

// A Sabbat vampire may follow a path, which comes at every influence phase : the way to be done
// with it until the end of the game is offered beside it ( it comes back from the engine settings )
const offersPaths = computed(
    () =>
        !engineStaging.value &&
        !pending.value?.combat &&
        !!pending.value?.options.some(option => option.kind == 'follow_path'),
)

function declinePaths() {
    hoverEngineCard(null)
    engineDeclinePaths(true)
}

function stage(choice: EngineStagingChoice, event: MouseEvent) {
    hoverEngineCard(null)
    engineNarrowStaging(choice.options, false, engineSourceOf(event))
}

function choose(option: OptionView) {
    hoverEngineCard(null)
    engineChooseOption(option.index)
}
</script>

<style lang="scss">
.engine-choices {
    gap: 6px;

    // The decision answered, held on screen until the next one comes
    &.is-held {
        pointer-events: none;
    }

    // In the panel that holds them : laid out like the panel's own content
    &.embedded {
        align-self: stretch;
        display: flex;
        flex-direction: column;
        align-items: center;
    }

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

    .engine-choices-buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
}
</style>
