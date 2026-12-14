<template>
    <DecisionBox
        v-if="current"
        class="engine-staging-box"
        :anchor="anchor"
        :color="color"
    >
        <div
            v-if="current.card"
            class="engine-staging-card"
        >
            {{ current.card.displayName }}
        </div>
        <div class="engine-staging-prompt">{{ prompt(current.step) }}</div>

        <EngineButtons>
            <EngineButton
                v-for="choice in buttons"
                :key="choice.key"
                class="small"
                :text="choice.label"
                @click="engineNarrowStaging(choice.options)"
                @mouseenter="hoverEngineCard(choice.card ?? current.card)"
                @mouseleave="hoverEngineCard(null)"
            >
                <template #default="{ full }">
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
                        :full="full"
                    />
                </template>
            </EngineButton>

            <EngineButton
                class="small is-danger"
                :text="t('common.cancel')"
                @click="engineCancelStaging()"
            />
        </EngineButtons>
    </DecisionBox>
</template>

<script setup lang="ts">
/**
 * The choice under way, in a box shown from where it started : the card that was clicked or
 * dropped, the button that was clicked.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import { Colors, colorCss } from '@/client/colors.ts'
import { engineClanName, engineModeAsDisciplineUses } from '@/client/engine/labels.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import { display } from '@/client/game/display.ts'
import { getPositionning } from '@/client/ui/context/floating/floatingActionsLayout.ts'
import DecisionBox, { type DecisionAnchor } from '@/client/ui/context/floating/DecisionBox.vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import EngineButton from '@/client/ui/ingame/engine/EngineButton.vue'
import EngineButtons from '@/client/ui/ingame/engine/EngineButtons.vue'
import DisciplineIcon from '@/client/ui/components/DisciplineIcon.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import {
    engineCancelStaging,
    engineNarrowStaging,
    engineStaging,
} from '@/client/engine/interaction.ts'
import type { EngineStagingChoice, EngineStagingStep } from '@/client/engine/types.ts'
import { Discipline, DisciplineLevel } from '@/shared/const/model.ts'
import { TOP_AREA_HEIGHT } from '@/shared/const/game.ts'

const engine = useEngineStore()
const gameState = useGameStateStore()
const gameBus = useGameBusStore()

const current = engineStaging

// The color of the cards it asks among when it asks among cards ( they glow it ), else the color
// of the cards that can be used
const color = computed(() =>
    colorCss(
        current.value?.step.choices.some(choice => choice.card) ?
            Colors.CARD_GLOW_CANDIDATE.color
        :   Colors.CARD_GLOW.color,
    ),
)

// A card dropped, or a card played, is moved by the table after the choice starts : look for it
// again once it has
const settled = ref(0)
watch(
    () => engine.stagingSource,
    () => requestAnimationFrame(() => requestAnimationFrame(() => settled.value++)),
)

const anchor = computed((): DecisionAnchor => {
    void settled.value
    const source = engine.stagingSource
    if (source && 'cardOid' in source) {
        const card = gameState.cards[source.cardOid]
        const place = card && getPositionning(card)
        if (place) {
            return { x: place.x, top: place.cardTop, bottom: place.cardBottom }
        }
        // A card of the hand
        const bounds = gameBus.handCardsBounds[source.cardOid]?.()
        if (bounds) {
            return {
                x: bounds.x + bounds.width / 2,
                top: bounds.y,
                bottom: bounds.y + bounds.height,
            }
        }
    } else if (source) {
        const { left, top, width, height } = source.rect
        return { x: left + width / 2, top, bottom: top + height }
    }
    // Not known where it started : under the top area
    const y = TOP_AREA_HEIGHT * display.scale
    return { x: display.actualWidth / 2, top: y, bottom: y }
})

const PROMPTS: Record<EngineStagingStep['ask'], I18NMessageId> = {
    card: 'engine.staging.askCard',
    ability: 'engine.staging.askAbility',
    actor: 'engine.staging.askActor',
    mode: 'engine.staging.askMode',
    target: 'engine.staging.askTarget',
    option: 'engine.staging.askOption',
}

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
.engine-staging-box {
    .engine-staging-card {
        font-size: 15px;
        font-weight: bold;
        text-align: center;
    }

    .engine-staging-prompt {
        font-size: 13px;
        text-align: center;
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
}
</style>
