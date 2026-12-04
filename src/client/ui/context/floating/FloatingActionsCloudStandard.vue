<template>
    <FloatingActionsList :actions="floatingActions" />
</template>

<script setup lang="ts">
/**
 * The floating actions of the cards of a regular game : the actions of the
 * selected minion, becoming a vampire, calling a referendum and attempting a
 * block. Each button declares what it stands for through the game mutations.
 */
import { computed } from 'vue'
import FloatingActionsList from '@/client/ui/context/floating/FloatingActionsList.vue'
import {
    getBlockPlacement,
    getMinionActionSlots,
    getPositionning,
    isCardReady,
    type FloatingActionData,
    type MinionActionEntry,
} from '@/client/ui/context/floating/floatingActionsLayout.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { MinionActionType, NO_BLOCK } from '@/shared/types/state.ts'
import { declareAction, startTargetDeclaration } from '@/client/game/declaration.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { useSelection } from '@/client/game/composables/useSelection.ts'
import { Card, Minion } from '@/shared/model/Card.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { t } from '@/client/i18n/index.ts'
import { selfCanAttemptBlock } from '@/client/state/self.ts'
import { getBlockingDecision } from '@/shared/state/gameplay/actionState.ts'

const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const players = usePlayersStore()
const { actionDeclarationEnabled } = useUIFeatures()
const { singleCard, primedMinion } = useSelection(() => gameBus.selectedCards)

const focusedCard = computed(() => {
    if (
        gameBus.contextMenu.show ||
        gameBus.declaringTargetOrigin ||
        gameBus.dragAttrs ||
        gameState.action ||
        gameState.combat ||
        gameState.referendum ||
        gameState.activePlayer != players.selfPlayer
    ) {
        return
    }

    // Main case : a selected minion capable of performing an action.
    if (primedMinion.value) {
        return primedMinion.value
    }

    // Alternate case : an embrace-like can become a vampire
    if (singleCard.value && canBecomeVampire(singleCard.value)) {
        return singleCard.value
    }

    // Alternate case : a card in play calls a referendum by cardtext
    if (singleCard.value && readyToCallReferendum(singleCard.value)) {
        return singleCard.value
    }

    return undefined
})

// Once an embrace-like has become a vampire, it is a regular minion : its
// cardtext still reads as embrace-like, but there is nothing left to become.
function canBecomeVampire(card: Card): boolean {
    return card.isEmbraceLike() && !card.isVampire()
}

// Cards that call a referendum by cardtext only do it from their place in play.
// A locked one still can : it is not an action it takes.
function readyToCallReferendum(card: Card): boolean {
    return isCardReady(card) && card.canCallReferendum()
}

// Every ready minion of our own can attempt to block the ongoing action, no
// selection needed, when we are an eligible blocker. This is distinct from
// focusedCard, which only lives on our own turn with nothing in progress : a
// block happens during another player's action, so it has its own gating.
const blockingMinions = computed<Minion[]>(() => {
    const selfPlayer = players.selfPlayer
    if (
        gameBus.contextMenu.show ||
        gameBus.declaringTargetOrigin ||
        gameBus.dragAttrs ||
        !selfPlayer ||
        !selfCanAttemptBlock()
    ) {
        return []
    }

    // On the shared Free Table there is no separate Ready region : gather our
    // own non-flipped minions straight from the table instead.
    if (gameState.isFreeTable && gameState.table) {
        return gameState.table.cards.filter(
            (c): c is Minion => c.isMinion() && !c.isFlipped && c.controller.oid == selfPlayer.oid,
        )
    }

    return selfPlayer.minionsReady
})

// The minion we are currently attempting the block with, if any. While one is
// set, it is the only minion that keeps a floating action ( to stop the block ).
const selfBlockingMinion = computed<Minion | null>(() => {
    const selfPlayer = players.selfPlayer
    if (!selfPlayer) {
        return null
    }
    const decision = getBlockingDecision(gameState, selfPlayer)
    return decision && decision.block !== NO_BLOCK ? decision.block : null
})

const floatingActions = computed<FloatingActionData[]>(() => {
    const actions: FloatingActionData[] = []

    const card = focusedCard.value
    if (card) {
        if (canBecomeVampire(card)) {
            actions.push(...getEmbraceLikeActions(card))
        }
        // Only a primed minion gets the action buttons, and focusedCard returns
        // it first, so this is that same card
        else if (primedMinion.value) {
            actions.push(...getActingMinionActions(primedMinion.value))
        }

        // Comes on top of whatever the card can do otherwise, minion or not
        if (readyToCallReferendum(card)) {
            actions.push(...getCallReferendumActions(card))
        }
    }

    // Block attempts live outside focusedCard : they happen during another
    // player's action, which focusedCard deliberately excludes, and show under
    // every eligible minion rather than only the selected one. Once a minion is
    // attempting the block, only that one keeps a button ( to stop the block ).
    const blocking = selfBlockingMinion.value
    for (const minion of blockingMinions.value) {
        if (blocking) {
            if (minion.oid == blocking.oid) {
                actions.push(...getBlockActions(minion, true))
            }
        } else {
            actions.push(...getBlockActions(minion, false))
        }
    }

    return actions
})

function getActingMinionActions(actingMinion: Minion): FloatingActionData[] {
    if (!actionDeclarationEnabled.value) {
        return []
    }

    return getMinionActionSlots(actingMinion).map(({ entry, ...placement }) => ({
        ...placement,
        ...getMinionActionBehaviour(actingMinion, entry),
    }))
}

// What a button of a minion does
function getMinionActionBehaviour(
    actingMinion: Minion,
    entry: MinionActionEntry,
): Pick<FloatingActionData, 'disabled' | 'onClick'> {
    switch (entry) {
        case 'bleed': {
            const prey = actingMinion.controller.prey
            return {
                onClick: () => {
                    if (prey) {
                        declareAction({
                            type: MinionActionType.Bleed,
                            actingMinion,
                            target: prey,
                        })
                    }
                },
            }
        }

        case 'hunt':
            return {
                onClick: () => {
                    declareAction({
                        type: MinionActionType.Hunt,
                        actingMinion,
                    })
                },
            }

        case 'diablerize': {
            const allVampiresInTorpor = getVampiresInTorpor()
            return {
                disabled: allVampiresInTorpor.length == 0,
                onClick: () => {
                    startTargetDeclaration(actingMinion)
                    gameBus.actionDeclaration = {
                        type: MinionActionType.Diablerize,
                        actingMinion,
                        usage: null,
                        validTargets: allVampiresInTorpor,
                        validActionCards: null,
                    }
                },
            }
        }

        case 'rescue': {
            const allVampiresInTorpor = getVampiresInTorpor()
            return {
                disabled: allVampiresInTorpor.length == 0,
                onClick: () => {
                    startTargetDeclaration(actingMinion)
                    gameBus.actionDeclaration = {
                        type: MinionActionType.RescueFromTorpor,
                        actingMinion,
                        usage: null,
                        validTargets: allVampiresInTorpor,
                        validActionCards: null,
                    }
                },
            }
        }

        case 'cardInHand': {
            const actionsInHand = actingMinion.controller.hand.cards.filter(
                card => card.isType.anyAction,
            )
            return {
                disabled: actionsInHand.length == 0,
                onClick: () => {
                    gameBus.actionDeclaration = {
                        type: MinionActionType.ActionCardFromHand,
                        actingMinion,
                        usage: null,
                        validTargets: null,
                        validActionCards: actionsInHand,
                    }
                },
            }
        }

        case 'cardInPlay': {
            const cardsInPlay = Object.values(gameState.cards).filter(card => card.isIn.controlled)
            return {
                onClick: () => {
                    gameBus.actionDeclaration = {
                        type: MinionActionType.ActionInPlay,
                        actingMinion,
                        usage: null,
                        validTargets: null,
                        validActionCards: cardsInPlay,
                    }
                },
            }
        }

        case 'leaveTorpor':
            return {
                onClick: () => {
                    declareAction({
                        type: MinionActionType.LeaveTorpor,
                        actingMinion,
                    })
                },
            }
    }
}

function getVampiresInTorpor() {
    return Object.values(gameState.players).flatMap(player => player.vampiresInTorpor)
}

function getCallReferendumActions(card: Card): FloatingActionData[] {
    const positionning = getPositionning(card)
    if (!positionning) {
        return []
    }
    const { x, northActionsTop, southActionsTop } = positionning

    return [
        {
            label: t('floatingActions.startReferendum'),
            left: x,
            translate: 'translateX(-50%)',
            // Above the card, like the embrace-like action. A minion already
            // has its action buttons up there, so it takes the free slot below.
            top: card.isMinion() ? southActionsTop : northActionsTop,
            onClick: () => {
                gameMutations.REFERENDUM_call.actSelf({ card })
            },
        },
    ]
}

function getBlockActions(minion: Minion, isBlocking: boolean): FloatingActionData[] {
    if (!actionDeclarationEnabled.value) {
        return []
    }

    const placement = getBlockPlacement(minion, isBlocking)
    if (!placement) {
        return []
    }
    return [
        {
            ...placement,
            onClick: () => {
                gameMutations.ACTION_declareBlock.actSelf({ block: isBlocking ? null : minion })
            },
        },
    ]
}

function getEmbraceLikeActions(embraceLike: Card): FloatingActionData[] {
    const positionning = getPositionning(embraceLike)
    if (!positionning) {
        return []
    }
    const { x, northActionsTopSmall } = positionning
    return [
        {
            label: t('floatingActions.becomeVampire'),
            left: x,
            translate: 'translateX(-50%)',
            top: northActionsTopSmall,
            onClick: () => {
                gameMutations.becomeVampire.actSelf({
                    card: embraceLike,
                })
            },
        },
    ]
}
</script>
