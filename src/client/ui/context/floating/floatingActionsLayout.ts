/**
 * Where the floating actions of a card go, and which buttons a minion gets.
 *
 * Shared by the regular and the engine floating actions : both show the same
 * buttons at the same places, and only differ in what a click does.
 */
import { t } from '@/client/i18n/index.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { getCardRectangle, getScreenPoint, getScreenScale } from '@/client/game/utils.ts'
import { Card, Minion } from '@/shared/model/Card.ts'

const CARD_ACTION_GAP = 10
const CARD_ACTION_HEIGHT = 45

// Where and how a floating action is drawn
export type FloatingActionPlacement = {
    label: string
    top: number
    left: number
    translate?: string
    small?: boolean
}

// An action the game is waiting on : framed in the color of the glow of its card, with a stem
// toward the card when it is the first one of it
export type FloatingActionDecision = {
    color: string
    // Which side of its card the action is on, for the stem
    stem?: 'above' | 'below'
}

export type FloatingActionData = FloatingActionPlacement & {
    disabled?: boolean
    decision?: FloatingActionDecision
    onClick: (event: MouseEvent) => void
}

// The buttons of a minion, by identifier
export type MinionActionEntry =
    | 'bleed'
    | 'hunt'
    | 'diablerize'
    | 'rescue'
    | 'leaveTorpor'
    | 'cardInHand'
    | 'cardInPlay'

export type MinionActionSlot = FloatingActionPlacement & {
    entry: MinionActionEntry
}

// A card is "ready" either via the standard Ready region, or ( Free Table ) via
// a non-flipped presence on the shared table - there is no separate Ready
// region there.
export function isCardReady(card: Card): boolean {
    const gameState = useGameStateStore()
    return card.isIn.ready || (gameState.isFreeTable && card.isIn.table && !card.isFlipped)
}

export function getPositionning(card: Card) {
    const scale = getScreenScale()
    const cardActionGap = CARD_ACTION_GAP * scale
    const cardActionHeight = CARD_ACTION_HEIGHT * scale

    // World position of the center of the card
    const worldPoint = useGameBusStore().cardsInGame[card.oid]?.getWorldPosition()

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

/**
 * The buttons a minion shows around its card : the ones it can have, whether
 * or not the game lets it use them right now.
 */
export function getMinionActionSlots(minion: Minion): MinionActionSlot[] {
    const positionning = getPositionning(minion)
    if (!positionning) {
        return []
    }

    const slots: MinionActionSlot[] = []
    const {
        cardActionGap,
        cardActionHeight,
        x,
        cardTop,
        northActionsTop,
        eastActionsLeft,
        westActionsRight,
    } = positionning

    if (isCardReady(minion)) {
        if (minion.controller.prey) {
            slots.push({
                entry: 'bleed',
                label: t('actionName.bleed'),
                left: x - cardActionGap,
                top: northActionsTop,
                translate: 'translateX(-100%)',
            })
        }

        if (minion.isVampire()) {
            slots.push({
                entry: 'hunt',
                label: t('actionName.hunt'),
                left: x,
                top: northActionsTop,
            })

            slots.push({
                entry: 'diablerize',
                label: t('actionName.diablerize'),
                left: eastActionsLeft,
                top: cardTop + cardActionHeight + cardActionGap,
            })

            slots.push({
                entry: 'rescue',
                label: t('floatingActions.rescue'),
                left: westActionsRight,
                top: cardTop + cardActionHeight + cardActionGap,
                translate: 'translateX(-100%)',
            })
        }

        slots.push({
            entry: 'cardInHand',
            label: t('floatingActions.cardInHand'),
            left: eastActionsLeft,
            top: cardTop,
        })

        slots.push({
            entry: 'cardInPlay',
            label: t('floatingActions.cardInPlay'),
            left: westActionsRight,
            top: cardTop,
            translate: 'translateX(-100%)',
        })
    }

    // Vampire in torpor : can only leave torpor.
    if (minion.isIn.torpor) {
        slots.push({
            entry: 'leaveTorpor',
            label: t('floatingActions.leaveTorpor'),
            left: x,
            translate: 'translateX(-50%)',
            top: northActionsTop,
        })
    }

    return slots
}

// The button to attempt a block with a minion, or to end the attempt
export function getBlockPlacement(
    minion: Minion,
    isBlocking: boolean,
): FloatingActionPlacement | null {
    const positionning = getPositionning(minion)
    if (!positionning) {
        return null
    }
    return {
        label: isBlocking ? t('floatingActions.endBlock') : t('floatingActions.attemptBlock'),
        left: positionning.x,
        translate: 'translateX(-50%)',
        top: positionning.northActionsTopSmall,
        small: true,
    }
}
