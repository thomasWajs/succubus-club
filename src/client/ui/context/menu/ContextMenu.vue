<template>
    <!-- prevent mouse events to reach the canvas with mousedown.stop -->
    <div
        v-if="gameBus.contextMenu.show && menuCard"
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
            v-if="menuCard.isIn.controlled"
            :closeOnClick="true"
            :command="commands.DeclareTarget"
        />

        <CommandContextMenuButton
            v-if="menuCard.isIn.uncontrolled"
            :command="commands.Influence"
        />

        <CommandStepperRow
            v-if="menuCard.isIn.play"
            :label="bloodLabel"
            :value="menuCard.blood"
            :gain="commands.GainBlood"
            :burn="commands.BurnBlood"
        />

        <CommandContextMenuButton
            v-if="menuCard.isIn.controlled"
            :command="commands.InvertLock"
            :closeOnClick="true"
        />

        <ContextMenuButton
            v-if="menuCard.isIn.controlled"
            :closeOnClick="true"
            :disabled="!menuCard.isMinion() || !minionCanAttemptBlock(gameState, menuCard)"
            :cardAction="attemptBlock"
        >
            {{ t('contextMenu.attemptBlock') }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="menuCard.isIn.controlled"
            :closeOnClick="true"
            :command="commands.TakeControl"
        />

        <ContextMenuButton
            v-if="menuCard.isIn.library || menuCard.isIn.crypt"
            :closeOnClick="true"
            :cardAction="(card: Card) => shuffleCardRegion(card.region)"
        >
            {{ shuffleLabel }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="menuCard.isIn.library || menuCard.isIn.crypt"
            :closeOnClick="true"
            :command="commands.QuickReveal"
        >
            {{
                menuCard == menuCard.region.firstCard ?
                    t('contextMenu.quickRevealTop')
                :   t('contextMenu.quickReveal')
            }}
        </CommandContextMenuButton>

        <SubmenuContextMenuButton
            v-if="menuCard.isIn.controlled"
            :submenuComponent="CountersSubmenu"
        >
            {{ t('contextMenu.counters') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="menuCard.isIn.controlled"
            :submenuComponent="MarkersSubmenu"
        >
            {{ t('contextMenu.markers') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="menuCard.isIn.controlled"
            :disabled="!menuCard.isMinion()"
            :submenuComponent="AttributesSubmenu"
        >
            {{ t('contextMenu.baseAttributes') }}
        </SubmenuContextMenuButton>

        <SubmenuContextMenuButton
            v-if="menuCard.isIn.controlled"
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
import { getShuffleSelection } from '@/client/utils.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { useCanvasShield } from '@/client/game/composables/useCanvasShield.ts'

const { onMouseDown, onMouseUp } = useCanvasShield()

const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const commands = useCommands()
const menuCard = computed(() => gameBus.contextMenu.card)

// "Blood" for vampires, "Life" for allies
const bloodLabel = computed(() =>
    menuCard.value?.bloodName == 'life' ? t('contextMenu.life') : t('contextMenu.blood'),
)

function attemptBlock(card: Card) {
    if (card.isMinion()) {
        gameMutations.ACTION_declareBlock.actSelf({ block: card })
    }
}

// The only entry reaching the whole selection : a shuffle is about the region, not the card
const shuffleSelectionSize = computed(() =>
    menuCard.value ? getShuffleSelection(menuCard.value.region).length : 0,
)

const shuffleLabel = computed(() =>
    shuffleSelectionSize.value ?
        t('contextMenu.shuffleSelection', { count: shuffleSelectionSize.value })
    : menuCard.value ?
        t('contextMenu.shuffle', { region: term('region', menuCard.value.region.name) })
    :   '',
)
</script>

<style lang="scss" scoped>
.card-context-menu {
    width: 250px;
}
</style>
