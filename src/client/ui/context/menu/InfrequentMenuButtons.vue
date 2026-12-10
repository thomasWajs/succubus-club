<template>
    <CommandContextMenuButton
        v-if="firstCard.isIn.controlled && !gameState.isEngine"
        :command="commands.Flip"
        :closeOnClick="true"
    />

    <ContextMenuButton
        v-if="
            (firstCard.isIn.hand || firstCard.isIn.library || firstCard.isIn.ashHeap) &&
            !gameState.isEngine
        "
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
        v-if="
            !firstCard.isIn.ashHeap &&
            !firstCard.isIn.removed &&
            (!gameState.isEngine || firstCard.isIn.hand)
        "
        :command="commands.MoveToAshHeap"
        :closeOnClick="true"
        :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
    >
        <template
            v-if="
                singleCard &&
                (firstCard.isIn.library || firstCard.isIn.crypt) &&
                firstCard == firstCard.region.firstCard
            "
        >
            {{ t('contextMenu.burnTopCard') }}
        </template>
        <template v-else-if="firstCard.isIn.hand">{{ t('contextMenu.discard') }}</template>
        <template v-else>
            {{ commands.MoveToAshHeap.label?.() }}
        </template>
    </CommandContextMenuButton>

    <CommandContextMenuButton
        v-if="
            !firstCard.isIn.uncontrolled &&
            !firstCard.isIn.crypt &&
            (!gameState.isEngine || firstCard.isIn.hand)
        "
        :command="commands.MoveToLibBottom"
        :closeOnClick="true"
        :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
    />

    <CommandContextMenuButton
        v-if="!firstCard.isIn.removed && !gameState.isEngine"
        :command="commands.RemoveFromGame"
        :closeOnClick="true"
        :hideKeyBinding="gameBus.contextMenu.fromStackRegion"
    />

    <ContextMenuButton
        v-if="(firstCard.isIn.play || firstCard.isIn.crypt) && !gameState.isEngine"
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
        v-if="singleCard && !singleCard.isVampire() && singleCard.isIn.ready && !gameState.isEngine"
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
        v-if="singleCard && !singleCard.isMinion() && singleCard.isIn.ready && !gameState.isEngine"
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
        v-if="firstCard.isIn.play && !gameState.isEngine"
        :command="commands.PingCard"
        :closeOnClick="true"
    />
</template>

<script setup lang="ts">
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { Card } from '@/shared/model/Card.ts'
import CommandContextMenuButton from '@/client/ui/context/menu/CommandContextMenuButton.vue'
import ContextMenuButton from '@/client/ui/context/menu/ContextMenuButton.vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { t } from '@/client/i18n/index.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import { useSelection } from '@/client/game/composables/useSelection.ts'

const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const players = usePlayersStore()
const commands = useCommands()
const { firstCard, singleCard } = useSelection(() => gameBus.contextMenu.cards)
</script>

<style lang="scss"></style>
