<template>
    <CentralPanel
        v-if="hasHint"
        class="declaration-hint"
    >
        <div>
            <template
                v-if="gameBus.actionDeclaration.type && gameBus.actionDeclaration.validTargets"
            >
                {{ t('declarationHint.selectBefore') }}
                <strong>{{ declaredActionName }}</strong> {{ t('declarationHint.target') }}
            </template>

            <template
                v-if="
                    gameBus.actionDeclaration.type == MinionActionType.ActionCardFromHand &&
                    gameBus.actionDeclaration.actingMinion
                "
            >
                <I18nT
                    keypath="declarationHint.chooseFromHand"
                    scope="global"
                    tag="span"
                >
                    <template #card
                        ><strong>{{ t('declarationHint.actionCard') }}</strong></template
                    >
                    <template #hand
                        ><strong>{{ t('declarationHint.hand') }}</strong></template
                    >
                </I18nT>
            </template>

            <template
                v-if="
                    gameBus.actionDeclaration.type == MinionActionType.ActionInPlay &&
                    gameBus.actionDeclaration.actingMinion
                "
            >
                <I18nT
                    keypath="declarationHint.chooseInPlay"
                    scope="global"
                    tag="span"
                >
                    <template #card
                        ><strong>{{ t('declarationHint.cardInPlay') }}</strong></template
                    >
                </I18nT>
            </template>
        </div>
    </CentralPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { I18nT } from 'vue-i18n'
import { useGameBusStore } from '@/client/store/bus.ts'
import { MinionActionType } from '@/shared/types/state.ts'
import { t } from '@/client/i18n/index.ts'
import { minionActionName } from '@/client/i18n/gameTerms.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'

const gameBus = useGameBusStore()

const declaredActionName = computed(() => {
    const type = gameBus.actionDeclaration.type
    return type && type in MinionActionType ? minionActionName(type as MinionActionType) : ''
})

// Mirrors the render conditions below : only show the panel when at least one
// hint actually has something to say, so it never appears as an empty box.
const hasHint = computed(() => {
    const declaration = gameBus.actionDeclaration
    return Boolean(
        (declaration.type && declaration.validTargets) ||
            (declaration.type == MinionActionType.ActionCardFromHand && declaration.actingMinion) ||
            (declaration.type == MinionActionType.ActionInPlay && declaration.actingMinion),
    )
})
</script>

<style lang="scss">
.central-panel.declaration-hint {
    padding: 1rem 2rem;
    font-size: 20px;
    color: light-dark($midnight-blue, $dusk-grey-9);
    text-decoration: underline;
    text-align: center;
}
</style>
