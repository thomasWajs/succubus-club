<template>
    <CentralPanel
        v-if="current"
        class="engine-staging"
        :title="current.card ? current.card.displayName : t('engine.staging.yourChoice')"
    >
        <div class="engine-staging-prompt">{{ prompt(current.step) }}</div>

        <div class="engine-staging-choices">
            <button
                v-for="choice in buttons"
                :key="choice.key"
                class="game-button small"
                @click="engineNarrowStaging(choice.options)"
                @mouseenter="hoverEngineCard(choice.card)"
                @mouseleave="hoverEngineCard(null)"
            >
                <span
                    v-if="current.step.ask == 'mode' && icons(choice).length > 0"
                    class="engine-staging-mode"
                >
                    <DisciplineIcon
                        v-for="icon in icons(choice)"
                        :key="`${icon.discipline}:${icon.level}`"
                        :discipline="icon.discipline"
                        :level="icon.level"
                    />
                    {{ levelName(choice) }}
                </span>
                <EngineText
                    v-else
                    :text="choice.label"
                    plain
                />
            </button>

            <button
                class="game-button small is-danger"
                @click="engineCancelStaging()"
            >
                {{ t('common.cancel') }}
            </button>
        </div>
    </CentralPanel>

    <CentralPanel
        v-else-if="picking"
        class="engine-staging"
        :title="engine.pending ? engineWindowName(engine.pending.window) : undefined"
    >
        <div
            v-if="engine.pending?.prompt"
            class="engine-staging-question"
        >
            <EngineText :text="engine.pending.prompt" />
        </div>
        <div class="engine-staging-prompt">{{ t('engine.staging.pickOrChoose') }}</div>
        <div class="engine-staging-choices">
            <button
                v-for="option in picks"
                :key="option.index"
                class="game-button small"
                @click="pick(option)"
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

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { t } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import {
    engineClanName,
    engineModeAsDisciplineUses,
    engineWindowName,
} from '@/client/engine/labels.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import DisciplineIcon from '@/client/ui/components/DisciplineIcon.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineChooseOption, engineOptionCards } from '@/client/engine/session.ts'
import type { OptionView } from '@/client/engine/api.ts'
import {
    engineCancelStaging,
    engineNarrowStaging,
    engineStaging,
    isPick,
} from '@/client/engine/interaction.ts'
import type { EngineStagingChoice, EngineStagingStep } from '@/client/engine/types.ts'
import { Discipline, DisciplineLevel } from '@/shared/const/model.ts'

const engine = useEngineStore()

const picks = computed(() => engine.pending?.options.filter(isPick) ?? [])
const picking = computed(() => picks.value.length > 0)

function pick(option: OptionView) {
    hoverEngineCard(null)
    engineChooseOption(option.index)
}

const PROMPTS: Record<EngineStagingStep['ask'], I18NMessageId> = {
    card: 'engine.staging.askCard',
    ability: 'engine.staging.askAbility',
    actor: 'engine.staging.askActor',
    mode: 'engine.staging.askMode',
    target: 'engine.staging.askTarget',
    option: 'engine.staging.askOption',
}

const current = engineStaging

function prompt(step: EngineStagingStep): string {
    if (step.ask == 'option' && step.choices.length == 1) {
        return t('engine.staging.confirm')
    }
    return (step.ask == 'target' && targetPrompt(step)) || t(PROMPTS[step.ask])
}

function targetPrompt(step: EngineStagingStep): string | undefined {
    const effects = (step.choices[0]?.options[0]?.effects ?? []).filter(
        effect => effect.on == 'target' && !effect.cost,
    )
    const lock = effects.find(effect => effect.kind == 'lock')
    const put = effects.find(effect => effect.kind == 'move' && effect.to == 'in_play')
    const effect = lock ?? put
    if (!effect) {
        return undefined
    }
    const clan = effect.clan ? engineClanName(effect.clan) : undefined
    if (lock) {
        return clan ?
                t('engine.staging.targetLock', { clan })
            :   t('engine.staging.targetLockMinion')
    }
    return clan ? t('engine.staging.targetPut', { clan }) : t('engine.staging.targetPutMinion')
}

const buttons = computed(
    () =>
        current.value?.step.choices.filter(
            choice => !choice.card || current.value?.step.ask == 'card',
        ) ?? [],
)

function icons(choice: EngineStagingChoice): { discipline: Discipline; level: DisciplineLevel }[] {
    const mode = choice.options[0].mode
    const all = engineModeAsDisciplineUses(mode)
    return !mode?.card_type && all.length == (mode?.disciplines ?? []).length ? all : []
}

function levelName(choice: EngineStagingChoice): string {
    const levels = new Set(icons(choice).map(icon => icon.level))
    return (
        levels.size != 1 ? ''
        : levels.has(DisciplineLevel.SUPERIOR) ? t('engine.levels.superior')
        : t('engine.levels.inferior')
    )
}

function onKey(event: KeyboardEvent) {
    if (event.key == 'Escape' && current.value) {
        engineCancelStaging()
    }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style lang="scss">
.engine-staging {
    .engine-staging-question {
        font-size: 15px;
        font-weight: bold;
        text-align: center;
    }

    .engine-staging-prompt {
        font-size: 14px;
        margin-bottom: 6px;
    }

    .engine-staging-mode {
        display: inline-flex;
        align-items: center;
        gap: 4px;

        .discipline-icon {
            height: 1.8em;
            width: 1.8em;
        }
    }

    .engine-staging-choices {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
}
</style>
