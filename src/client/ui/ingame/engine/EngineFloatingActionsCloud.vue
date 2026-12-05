<template>
    <FloatingActionsList :actions="floatingActions" />
</template>

<script setup lang="ts">
/**
 * The floating actions of the cards of a game run by the engine.
 *
 * They are the buttons of SC's menu of actions : around the selected minion,
 * the same buttons as a regular game, each one narrowing down the engine
 * options of its entry ; under every minion able to block, the block attempt ;
 * and under the cards the engine offers a one-click option on.
 */
import { computed } from 'vue'
import FloatingActionsList from '@/client/ui/context/floating/FloatingActionsList.vue'
import {
    type FloatingActionData,
    getBlockPlacement,
    getMinionActionSlots,
    getPositionning,
} from '@/client/ui/context/floating/floatingActionsLayout.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { getScreenScale } from '@/client/game/utils.ts'
import { useSelection } from '@/client/game/composables/useSelection.ts'
import { Minion } from '@/shared/model/Card.ts'
import { t } from '@/client/i18n/index.ts'
import {
    engineCardOptions,
    engineChooseOption,
    engineOptionCards,
} from '@/client/engine/session.ts'
import { engineMinionMenuOptions, engineNarrowStaging } from '@/client/engine/interaction.ts'
import type { EngineMinionMenuEntry } from '@/client/engine/types.ts'
import type { OptionView } from '@/client/engine/api.ts'

const gameBus = useGameBusStore()
const engine = useEngineStore()
const { primedMinion } = useSelection(() => gameBus.selectedCards)

const ENGINE_ACTION_HEIGHT = 26

const floatingActions = computed<FloatingActionData[]>(() => [
    ...getMinionActions(),
    ...getBlockActions(),
    ...getCardOptionActions(),
])

// The buttons around the selected minion, each one standing for an entry of
// the engine's menu
function getMinionActions(): FloatingActionData[] {
    const minion = primedMinion.value
    if (!minion || gameBus.contextMenu.show || gameBus.declaringTargetOrigin || gameBus.dragAttrs) {
        return []
    }

    const menu = engineMinionMenuOptions(minion)
    const positionning = getPositionning(minion)
    if (!menu || !positionning || engine.staging) {
        return []
    }

    const slots = getMinionActionSlots(minion)
    const actions = slots.map(({ entry, ...placement }): FloatingActionData => {
        const options = menu[entry]
        return {
            ...placement,
            disabled: options.length == 0,
            onClick: () => engineNarrowStaging(options),
        }
    })

    // What the engine offers that no button above stands for
    const built = new Set<string>(slots.map(slot => slot.entry))
    const other = (Object.keys(menu) as EngineMinionMenuEntry[])
        .filter(entry => !built.has(entry))
        .flatMap(entry => menu[entry])
    if (other.length > 0) {
        const otherLabel = t('floatingActions.otherActions')
        actions.push({
            label: other.length == 1 ? (other[0].text ?? otherLabel) : otherLabel,
            left: positionning.x,
            translate: 'translateX(-50%)',
            top: positionning.southActionsTop,
            onClick: () => engineNarrowStaging(other),
        })
    }
    return actions
}

// The minions the engine lets block, whoever is selected, with the options each
// one can block with
function getBlockers(): { minion: Minion; options: OptionView[] }[] {
    if (gameBus.contextMenu.show || gameBus.dragAttrs) {
        return []
    }
    const blockers = new Map<string, { minion: Minion; options: OptionView[] }>()
    for (const option of engine.pending?.options ?? []) {
        if (option.kind != 'declare_block') {
            continue
        }
        const card = engineOptionCards(option)[0]
        if (card?.isMinion()) {
            const blocker = blockers.get(card.oid) ?? { minion: card, options: [] }
            blocker.options.push(option)
            blockers.set(card.oid, blocker)
        }
    }
    return [...blockers.values()]
}

function getBlockActions(): FloatingActionData[] {
    return getBlockers().flatMap(({ minion, options }) => {
        const placement = getBlockPlacement(minion, false)
        if (!placement) {
            return []
        }
        return [{ ...placement, onClick: () => engineNarrowStaging(options) }]
    })
}

// The cards the engine offers an option on, the options of a card stacked under it
function getCardOptionActions(): FloatingActionData[] {
    if (gameBus.contextMenu.show || gameBus.declaringTargetOrigin || gameBus.dragAttrs) {
        return []
    }
    const actions: FloatingActionData[] = []
    const stacked: Record<string, number> = {}
    for (const { card, option, label } of engineCardOptions()) {
        const positionning = getPositionning(card)
        if (!positionning) {
            continue
        }
        const { x, southActionsTop, cardActionGap } = positionning
        const rank = stacked[card.oid] ?? 0
        stacked[card.oid] = rank + 1
        actions.push({
            label,
            left: x,
            translate: 'translateX(-50%)',
            top:
                southActionsTop +
                rank * (ENGINE_ACTION_HEIGHT * getScreenScale() + cardActionGap / 2),
            small: true,
            onClick: () => engineChooseOption(option.index),
        })
    }
    return actions
}
</script>
