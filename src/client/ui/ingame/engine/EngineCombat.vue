<template>
    <CombatInfos
        v-if="engineCombatShown"
        :title="t('engine.choices.afterBlock')"
        :round="combat?.round"
        :step="step"
        :sides="combat?.sides ?? []"
        :range="range"
        :involved="combat?.involved ?? false"
    >
        <EngineButtons>
            <EngineButton
                v-for="option in combatOptions"
                :key="option.index"
                :text="engineOptionText(option)"
                @click="choose(option)"
                @mouseenter="hoverEngineCard(engineOptionCards(option)[0])"
                @mouseleave="hoverEngineCard(null)"
            />
            <EngineButton
                v-for="choice in cardsPlayed"
                :key="choice.key"
                :text="choice.label"
                @click="stage(choice, $event)"
                @mouseenter="hoverEngineCard(choice.card)"
                @mouseleave="hoverEngineCard(null)"
            />
            <EngineOrPass
                v-if="engineCombatMoves && plainPass"
                :option="plainPass"
            />
        </EngineButtons>

        <!-- What the decision asks beside the combat's own moves ( a number, a card to pick... ) -->
        <EngineChoices
            v-if="engineChoicesPlace == 'combat'"
            embedded
        />
    </CombatInfos>
</template>

<script setup lang="ts">
/**
 * The combat of a game run by the engine : the steps it offers as buttons ( and what follows a
 * block ), and the cards that can be played as strikes, maneuvers, ...
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { engineCombatStepName, engineOptionText } from '@/client/engine/labels.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import { engineChooseOption, engineOptionCards } from '@/client/engine/session.ts'
import {
    engineCardChoices,
    engineChoicesPlace,
    engineCombatMoves,
    engineCombatOptions,
    engineCombatShown,
    engineNarrowStaging,
    enginePlainPass,
    engineSourceOf,
} from '@/client/engine/interaction.ts'
import type { EngineStagingChoice } from '@/client/engine/types.ts'
import type { OptionView } from '@/client/engine/api.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import CombatInfos from '@/client/ui/ingame/topArea/central/CombatInfos.vue'
import EngineButton from '@/client/ui/ingame/engine/EngineButton.vue'
import EngineButtons from '@/client/ui/ingame/engine/EngineButtons.vue'
import EngineOrPass from '@/client/ui/ingame/engine/EngineOrPass.vue'
import EngineChoices from '@/client/ui/ingame/engine/EngineChoices.vue'

const engine = useEngineStore()

const pending = computed(() => engine.pending)
// The combat as the last step left it : it stays on screen while the engine plays on, between
// two decisions of the user's
const combat = computed(() => engine.combat)
const combatOptions = computed(() => engineCombatOptions(pending.value?.options ?? []))
const cards = computed(() => engineCardChoices(pending.value?.options ?? []))
// The cards played in the combat : out of it, the choices' panel lists them
const cardsPlayed = computed(() => (pending.value?.combat ? cards.value : []))
const plainPass = enginePlainPass

// What the engine tells about the range, null while it is not determined
const range = computed(() => {
    const current = combat.value?.range
    return current == 'close' || current == 'long' ? current : null
})

const step = computed(() =>
    engine.combatWindow ? engineCombatStepName(engine.combatWindow) : null,
)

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
.combat-infos {
    min-height: 150px;
}
</style>
