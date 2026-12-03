<template>
    <TransitionGroup name="floating">
        <FloatingAction
            v-for="action in floatingActions"
            :key="action.label + action.top + action.left"
            :top="action.top"
            :left="action.left"
            :translate="action.translate"
            :disabled="action.disabled"
            :small="action.small"
            @click="action.onClick"
        >
            {{ action.label }}
        </FloatingAction>
    </TransitionGroup>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import FloatingAction from '@/client/ui/context/floating/FloatingAction.vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { getCardRectangle, getScreenPoint, getScreenScale } from '@/client/game/utils.ts'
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
import { chooseEngineOption, engineCardOptions, engineOptionCards } from '@/client/engine/driver.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import {
    minionMenuOptions,
    narrowStaging,
    type MinionMenuEntry,
} from '@/client/engine/interaction.ts'
import { useEngineMode } from '@/client/engine/mode.ts'

const gameBus = useGameBusStore()
const gameState = useGameStateStore()
const { isEngine } = useEngineMode()
const players = usePlayersStore()
const { actionDeclarationEnabled } = useUIFeatures()
const { singleCard, primedMinion } = useSelection(() => gameBus.selectedCards)

type FloatingActionData = {
    label: string
    // The entry of the engine's menu this button stands for ( engine games )
    entry?: MinionMenuEntry
    top: number
    left: number
    translate?: string
    disabled?: boolean
    small?: boolean
    onClick: VoidFunction
}

const CARD_ACTION_GAP = 10
const CARD_ACTION_HEIGHT = 45
const ENGINE_ACTION_HEIGHT = 26

const focusedCard = computed(() => {
    if (gameBus.contextMenu.show || gameBus.declaringTargetOrigin || gameBus.dragAttrs) {
        return
    }
    if (isEngine.value && primedMinion.value) {
        return primedMinion.value
    }
    if (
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

// A card is "ready" either via the standard Ready region, or ( Free Table ) via
// a non-flipped presence on the shared table - there is no separate Ready
// region there.
function isCardReady(card: Card): boolean {
    return card.isIn.ready || (gameState.isFreeTable && card.isIn.table && !card.isFlipped)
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
    if (isEngine.value) {
        return engineBlockers()
    }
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
    if (!selfPlayer || isEngine.value) {
        return null
    }
    const decision = getBlockingDecision(gameState, selfPlayer)
    return decision && decision.block !== NO_BLOCK ? decision.block : null
})

const floatingActions = computed<FloatingActionData[]>(() => {
    const actions: FloatingActionData[] = []

    const card = focusedCard.value
    if (card) {
        if (canBecomeVampire(card) && !isEngine.value) {
            actions.push(...getEmbraceLikeActions(card))
        }
        // Only a primed minion gets the action buttons, and focusedCard returns
        // it first, so this is that same card
        else if (primedMinion.value) {
            actions.push(...getActingMinionActions(primedMinion.value))
        }

        // Comes on top of whatever the card can do otherwise, minion or not
        if (readyToCallReferendum(card) && !isEngine.value) {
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

    actions.push(...getEngineActions())

    return actions
})

function getEngineActions(): FloatingActionData[] {
    if (
        !isEngine.value ||
        gameBus.contextMenu.show ||
        gameBus.declaringTargetOrigin ||
        gameBus.dragAttrs
    ) {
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
            onClick: () => chooseEngineOption(option.index),
        })
    }
    return actions
}

function engineBlockers(): Minion[] {
    if (gameBus.contextMenu.show || gameBus.dragAttrs) {
        return []
    }
    const seen = new Set<string>()
    const blockers: Minion[] = []
    for (const option of useEngineStore().pending?.options ?? []) {
        if (option.kind != 'declare_block') {
            continue
        }
        const card = engineOptionCards(option)[0]
        if (card?.isMinion() && !seen.has(card.oid)) {
            seen.add(card.oid)
            blockers.push(card)
        }
    }
    return blockers
}

function getPositionning(card: Card) {
    const scale = getScreenScale()
    const cardActionGap = CARD_ACTION_GAP * scale
    const cardActionHeight = CARD_ACTION_HEIGHT * scale

    // World position of the center of the card
    const worldPoint = gameBus.cardsInGame[card.oid]?.getWorldPosition()

    if (!worldPoint) {
        return null
    }

    const { x, y } = getScreenPoint(worldPoint.x, worldPoint.y)
    const rect = getCardRectangle(card)

    const cardTop = y - (rect.height * scale) / 2
    const cardBottom = y + (rect.height * scale) / 2
    const cardRight = x + (rect.width * scale) / 2
    const cardLeft = x - (rect.width * scale) / 2

    const northActionsTop = cardTop - cardActionHeight - cardActionGap
    const southActionsTop = cardBottom + cardActionGap
    const eastActionsLeft = cardRight + cardActionGap
    const westActionsRight = cardLeft - cardActionGap

    const northActionsTopSmall = northActionsTop + cardActionGap * 2

    return {
        cardActionGap,
        cardActionHeight,
        x,
        y,
        cardTop,
        cardBottom,
        cardRight,
        cardLeft,
        northActionsTop,
        southActionsTop,
        eastActionsLeft,
        westActionsRight,
        northActionsTopSmall,
    }
}

function getActingMinionActions(actingMinion: Minion): FloatingActionData[] {
    if (!actionDeclarationEnabled.value && !isEngine.value) {
        return []
    }

    const positionning = getPositionning(actingMinion)
    if (!positionning) {
        return []
    }

    const actions: FloatingActionData[] = []
    const {
        cardActionGap,
        cardActionHeight,
        x,
        cardTop,
        northActionsTop,
        eastActionsLeft,
        westActionsRight,
    } = positionning

    const prey = actingMinion.controller.prey
    const allVampiresInTorpor = Object.values(gameState.players).flatMap(
        player => player.vampiresInTorpor,
    )
    const actionsInHand = actingMinion.controller.hand.cards.filter(card => card.isType.anyAction)
    const cardsInPlay = Object.values(gameState.cards).filter(card => card.isIn.controlled)

    if (isCardReady(actingMinion)) {
        if (prey) {
            actions.push({
                label: t('actionName.bleed'),
                entry: 'bleed',
                left: x - cardActionGap,
                top: northActionsTop,
                translate: 'translateX(-100%)',
                onClick: () => {
                    declareAction({
                        type: MinionActionType.Bleed,
                        actingMinion,
                        target: prey,
                    })
                },
            })
        }

        if (actingMinion.isVampire()) {
            actions.push({
                label: t('actionName.hunt'),
                entry: 'hunt',
                left: x,
                top: northActionsTop,
                onClick: () => {
                    declareAction({
                        type: MinionActionType.Hunt,
                        actingMinion,
                    })
                },
            })

            actions.push({
                label: t('actionName.diablerize'),
                entry: 'diablerize',
                left: eastActionsLeft,
                top: cardTop + cardActionHeight + cardActionGap,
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
            })

            actions.push({
                label: t('floatingActions.rescue'),
                entry: 'rescue',
                left: westActionsRight,
                top: cardTop + cardActionHeight + cardActionGap,
                translate: 'translateX(-100%)',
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
            })
        }

        actions.push({
            label: t('floatingActions.cardInHand'),
            entry: 'cardInHand',
            left: eastActionsLeft,
            top: cardTop,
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
        })

        actions.push({
            label: t('floatingActions.cardInPlay'),
            entry: 'cardInPlay',
            left: westActionsRight,
            top: cardTop,
            translate: 'translateX(-100%)',
            onClick: () => {
                gameBus.actionDeclaration = {
                    type: MinionActionType.ActionInPlay,
                    actingMinion,
                    usage: null,
                    validTargets: null,
                    validActionCards: cardsInPlay,
                }
            },
        })
    }

    // Vampire in torpor : can only leave torpor.
    if (actingMinion.isIn.torpor) {
        actions.push({
            label: t('floatingActions.leaveTorpor'),
            entry: 'leaveTorpor',
            left: x,
            translate: 'translateX(-50%)',
            top: northActionsTop,
            onClick: () => {
                declareAction({
                    type: MinionActionType.LeaveTorpor,
                    actingMinion,
                })
            },
        })
    }

    return isEngine.value ? withEngineOptions(actingMinion, actions) : actions
}

function withEngineOptions(minion: Minion, actions: FloatingActionData[]): FloatingActionData[] {
    const menu = minionMenuOptions(minion)
    const positionning = getPositionning(minion)
    if (!menu || !positionning || useEngineStore().staging) {
        return []
    }
    const engineActions = actions.map((action): FloatingActionData => {
        const options = (action.entry && menu[action.entry]) || []
        return {
            ...action,
            disabled: options.length == 0,
            onClick: () => narrowStaging(options),
        }
    })
    const built = new Set(actions.map(action => action.entry))
    const other = (Object.keys(menu) as MinionMenuEntry[])
        .filter(entry => !built.has(entry))
        .flatMap(entry => menu[entry])
    if (other.length > 0) {
        const otherLabel = t('floatingActions.otherActions')
        engineActions.push({
            label: other.length == 1 ? (other[0].text ?? otherLabel) : otherLabel,
            left: positionning.x,
            translate: 'translateX(-50%)',
            top: positionning.southActionsTop,
            onClick: () => narrowStaging(other),
        })
    }
    return engineActions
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
    if (!actionDeclarationEnabled.value && !isEngine.value) {
        return []
    }

    const positionning = getPositionning(minion)
    if (!positionning) {
        return []
    }
    const { x, northActionsTopSmall } = positionning
    return [
        {
            label: isBlocking ? t('floatingActions.endBlock') : t('floatingActions.attemptBlock'),
            left: x,
            translate: 'translateX(-50%)',
            top: northActionsTopSmall,
            small: true,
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

<style lang="scss">
.floating-enter-active {
    transition: opacity 0.1s ease-out;
    transition-delay: 0.05s;
}

.floating-leave-active {
    transition: opacity 0.1s ease-in;
}

.floating-enter-from,
.floating-leave-to {
    opacity: 0;
}
</style>
