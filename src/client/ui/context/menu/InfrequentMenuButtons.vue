<template>
    <template v-if="menuCard">
        <CommandContextMenuButton
            v-if="menuCard.isIn.controlled"
            :command="commands.Flip"
            :closeOnClick="true"
        />

        <ContextMenuButton
            v-if="menuCard.isIn.hand || menuCard.isIn.library || menuCard.isIn.ashHeap"
            :closeOnClick="true"
            :cardAction="
                (card: Card) =>
                    gameMutations.playFaceDown.actSelf({
                        card: card,
                    })
            "
        >
            {{ t('contextMenu.playFaceDown') }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="!menuCard.isIn.ashHeap && !menuCard.isIn.removed"
            :command="commands.MoveToAshHeap"
            :closeOnClick="true"
            :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
        >
            <template
                v-if="
                    (menuCard.isIn.library || menuCard.isIn.crypt) &&
                    menuCard == menuCard.region.firstCard
                "
            >
                {{ t('contextMenu.burnTopCard') }}
            </template>
            <template v-else-if="menuCard.isIn.hand">{{ t('contextMenu.discard') }}</template>
            <template v-else>
                {{ commands.MoveToAshHeap.label?.() }}
            </template>
        </CommandContextMenuButton>

        <CommandContextMenuButton
            v-if="!menuCard.isIn.uncontrolled && !menuCard.isIn.crypt"
            :command="commands.MoveToLibBottom"
            :closeOnClick="true"
            :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
        />

        <CommandContextMenuButton
            v-if="!menuCard.isIn.removed"
            :command="commands.RemoveFromGame"
            :closeOnClick="true"
            :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
        />

        <ContextMenuButton
            v-if="menuCard.isIn.play || menuCard.isIn.crypt"
            :closeOnClick="true"
            :cardAction="
                (card: Card) =>
                    players.selfPlayer ?
                        gameMutations.moveToBottom.actSelf({
                            card: card,
                            toCardRegion: players.selfPlayer.crypt,
                        })
                    :   null
            "
        >
            {{ t('contextMenu.moveToCryptBottom') }}
        </ContextMenuButton>

        <ContextMenuButton
            v-if="!menuCard.isVampire() && menuCard.isIn.ready"
            :closeOnClick="true"
            :cardAction="
                (card: Card) =>
                    gameMutations.becomeVampire.actSelf({
                        card: card,
                    })
            "
        >
            {{ t('contextMenu.becomeVampire') }}
        </ContextMenuButton>

        <ContextMenuButton
            v-if="!menuCard.isMinion() && menuCard.isIn.ready"
            :closeOnClick="true"
            :cardAction="
                (card: Card) =>
                    gameMutations.becomeMinion.actSelf({
                        card: card,
                    })
            "
        >
            {{ t('contextMenu.becomeAlly') }}
        </ContextMenuButton>

        <CommandContextMenuButton
            v-if="menuCard.isIn.play"
            :command="commands.PingCard"
            :closeOnClick="true"
        />
    </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { Card } from '@/shared/model/Card.ts'
import CommandContextMenuButton from '@/client/ui/context/menu/CommandContextMenuButton.vue'
import ContextMenuButton from '@/client/ui/context/menu/ContextMenuButton.vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { t } from '@/client/i18n/index.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'

const gameBus = useGameBusStore()
const players = usePlayersStore()
const commands = useCommands()
const menuCard = computed(() => gameBus.contextMenu.card)
</script>

<style lang="scss"></style>
