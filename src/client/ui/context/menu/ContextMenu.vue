<template>
    <!-- prevent mouse events to reach the canvas with mousedown.stop -->
    <div
        v-if="gameBus.contextMenu.show && gameBus.contextMenu.cards.length"
        class="context-menu card-context-menu"
        :style="{
            left: gameBus.contextMenu.x + 20 + 'px',
            top: gameBus.contextMenu.y + 10 + 'px',
        }"
        @mousedown="onMouseDown"
        @mouseup="onMouseUp"
        @touchstart.stop
    >
        <CommandContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :closeOnClick="true"
            :command="commands.DeclareTarget"
        />

        <CommandContextMenuButton
            v-if="firstCard.isIn.uncontrolled"
            :command="commands.Influence"
        />

        <CommandStepperRow
            v-if="firstCard.isIn.play"
            :label="bloodLabel"
            :value="singleCard ? singleCard.blood : '-'"
            :gain="commands.GainBlood"
            :burn="commands.BurnBlood"
        />

        <CommandContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :command="commands.InvertLock"
            :closeOnClick="true"
        />

        <ContextMenuButton
            v-if="firstCard.isIn.controlled"
            :closeOnClick="true"
            :disabled="blockDisabled"
            :cardAction="
                () =>
                    singleMinion ?
                        gameMutations.ACTION_declareBlock.actSelf({
                            block: singleMinion,
                        })
                    :   null
            "
        >
            {{ t('contextMenu.attemptBlock') }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :closeOnClick="true"
            :command="commands.TakeControl"
        />

        <ContextMenuButton
            v-if="(firstCard.isIn.library || firstCard.isIn.crypt) && !gameState.isEngine"
            :closeOnClick="true"
            :cardAction="
                (card: Card) => (card == firstCard ? shuffleCardRegion(card.region) : undefined)
            "
        >
            {{ shuffleLabel }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="(firstCard.isIn.library || firstCard.isIn.crypt) && !gameState.isEngine"
            :closeOnClick="true"
            :command="commands.QuickReveal"
        >
            {{
                firstCard == firstCard.region.firstCard ?
                    t('contextMenu.quickRevealTop')
                :   t('contextMenu.quickReveal')
            }}
        </CommandContextMenuButton>

        <SubmenuContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :submenuComponent="CountersSubmenu"
        >
            {{ t('contextMenu.counters') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :disabled="!singleCard"
            :submenuComponent="MarkersSubmenu"
        >
            {{ t('contextMenu.markers') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :disabled="!singleMinion"
            :submenuComponent="AttributesSubmenu"
        >
            {{ t('contextMenu.baseAttributes') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="firstCard.isIn.controlled && !gameState.isEngine"
            :submenuComponent="InfrequentMenuButtons"
        >
            {{ t('contextMenu.more') }}
        </SubmenuContextMenuButton>
        <InfrequentMenuButtons v-else />
    </div>
</template>

<script setup lang="ts">
import { useGameStateStore } from '@/client/store/gameState.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { Card } from '@/shared/model/Card.ts'
import ContextMenuButton from '@/client/ui/context/menu/ContextMenuButton.vue'
import CommandContextMenuButton from '@/client/ui/context/menu/CommandContextMenuButton.vue'
import CommandStepperRow from '@/client/ui/context/menu/CommandStepperRow.vue'
import SubmenuContextMenuButton from '@/client/ui/context/menu/SubmenuContextMenuButton.vue'
import MarkersSubmenu from '@/client/ui/context/menu/MarkersSubmenu.vue'
import CountersSubmenu from '@/client/ui/context/menu/CountersSubmenu.vue'
import AttributesSubmenu from '@/client/ui/context/menu/AttributesSubmenu.vue'
import { minionCanAttemptBlock } from '@/shared/state/gameplay/actionState.ts'
import InfrequentMenuButtons from '@/client/ui/context/menu/InfrequentMenuButtons.vue'
import { shuffleCardRegion } from '@/client/state/gameMutations.ts'
import { computed } from 'vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import { useSelection } from '@/client/game/composables/useSelection.ts'
import { getShuffleSelection } from '@/client/utils.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { useCanvasShield } from '@/client/game/composables/useCanvasShield.ts'
import { engineCanBlock } from '@/client/engine/session.ts'

const { onMouseDown, onMouseUp } = useCanvasShield()

const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const commands = useCommands()
const { firstCard, singleCard, singleMinion } = useSelection(() => gameBus.contextMenu.cards)

// Attempting a block : with the rules engine, when it lets this minion block
const blockDisabled = computed(() =>
    gameState.isEngine ?
        !singleMinion.value || !engineCanBlock(singleMinion.value)
    :   !singleMinion.value || !minionCanAttemptBlock(gameState, singleMinion.value),
)

// "Blood" for vampires, "Life" for allies, "Blood / Life" for a mixed selection
const bloodLabel = computed(() => {
    const names = new Set(gameBus.contextMenu.cards.map(card => card.bloodName))
    if (names.size > 1) {
        return t('contextMenu.bloodOrLife')
    }
    return names.has('life') ? t('contextMenu.life') : t('contextMenu.blood')
})

const shuffleSelectionSize = computed(() =>
    firstCard.value ? getShuffleSelection(firstCard.value.region).length : 0,
)

const shuffleLabel = computed(() =>
    shuffleSelectionSize.value ?
        t('contextMenu.shuffleSelection', { count: shuffleSelectionSize.value })
    : firstCard.value ?
        t('contextMenu.shuffle', { region: term('region', firstCard.value.region.name) })
    :   '',
)
</script>

<style lang="scss" scoped>
.card-context-menu {
    width: 250px;
}
</style>
