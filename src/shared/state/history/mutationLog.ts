import { Player, type Standing } from '@/shared/model/Player.ts'
import { Card } from '@/shared/model/Card.ts'
import { signedAmount } from '@/shared/state/history/logEntries.ts'
import { cardLogRef, playerLogRef, revealedCardLogRef } from '@/shared/const/game.ts'
import { MinionAction, MinionActionType } from '@/shared/types/state.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { LogDetail, LogDetailIcon } from '@/shared/types/history.ts'
import { type I18NMessage, msg } from '@/shared/i18n/message.ts'
import {
    logActionNameMessage,
    logActionVerbMessage,
    logCardVerbMessage,
    regionMessage,
} from '@/shared/i18n/gameMessages.ts'
import * as actions from '@/shared/state/gameplay/minionActions.ts'
import { disciplineUsesImg } from '@/shared/disciplineIcons.ts'

// Helpers writing the log messages and details of the mutations

// How a mutation completing the action in progress goes in the line of its declaration
export type ActionLineFold = 'replace' | 'silent' | null

// A player, or a card other than the mutation's own, in a log message ( see LOG_REF_REGEX ). The
// card is named to the players who can see it when logged ( see secureLogRefs )
export function logPlayer(player: Player | null | undefined): string {
    return player ? playerLogRef(player.oid) : ''
}
export function logCard(card: Card): string {
    return cardLogRef(card.oid)
}
// A card the message reveals to all, even from the hand : the card of a declared action
export function logRevealedCard(card: Card): string {
    return revealedCardLogRef(card.oid)
}

// A counter after a change of `amount`, with its value before ( "pool 15 → 12" ). The icon,
// when there's one, replaces the label
export function counterDetail(
    label: I18NMessage,
    value: number,
    amount: number,
    icon?: LogDetailIcon,
): LogDetail {
    return { label, icon, from: `${value - amount}`, value: `${value}` }
}

// "blood" for a vampire, "life" for an ally
export function bloodNameMessage(card: Card): I18NMessage {
    return card.bloodName === 'blood' ? msg('log.detail.blood') : msg('log.detail.life')
}

// Blood is the drop, the life of an ally keeps its label
export function bloodDetail(card: Card, amount: number): LogDetail {
    return counterDetail(
        bloodNameMessage(card),
        card.blood,
        amount,
        card.bloodName === 'blood' ? 'blood' : undefined,
    )
}

export function poolDetail(player: Player, amount: number): LogDetail {
    return counterDetail(msg('log.detail.pool'), player.pool, amount, 'pool')
}

// What a pool change did to the player's standing : out of the game or back in, the predator's VP
export function standingDetails(
    player: Player,
    standing: Standing | null | undefined,
): LogDetail[] {
    if (!standing) {
        return []
    }
    const details: LogDetail[] = [
        {
            value: msg(standing.isOusted ? 'log.ousted' : 'log.backInGame', {
                player: logPlayer(player),
            }),
        },
    ]
    if (standing.predator) {
        details.push({
            value: msg('log.changeVictoryPoints', {
                amount: signedAmount(standing.victoryPoints),
                player: logPlayer(standing.predator),
            }),
        })
    }
    return details
}

// A region of a player : "Bob's Hand"
export function logRegionOf(region: AnyCardRegion): I18NMessage {
    const owner = region.owner
    const name = regionMessage(region.name)
    return owner ? msg('log.regionOf', { owner: logPlayer(owner), region: name }) : name
}

// A region in a log message : its owner is named unless it is the author ( the author heads the
// log block )
export function logRegion(region: AnyCardRegion, author: Player): I18NMessage {
    const owner = region.owner
    return owner && owner.oid !== author.oid ? logRegionOf(region) : regionMessage(region.name)
}

// The action in a log message : its card from hand, the card in play providing it ( "Powerbase's
// action", "Eulogio's action" for a vampire's own ), else its name
export function logActionName(minionAction: MinionAction): I18NMessage | string {
    if (minionAction.type == MinionActionType.ActionCardFromHand) {
        return logRevealedCard(minionAction.card)
    }
    if (minionAction.type == MinionActionType.ActionInPlay && minionAction.card) {
        return msg('log.actionOf', { card: logCard(minionAction.card) })
    }
    return (
        logActionNameMessage(minionAction.type) ??
        msg('log.raw', { text: actions.getName(minionAction).toLowerCase() })
    )
}

function logTarget(target: Card | Player): string {
    return target instanceof Card ? logCard(target) : logPlayer(target)
}

// What an action is, in a few words and plain names, for a title : "Eulogio performs Govern the
// Unaligned", "Eulogio bleeds". Neither its target nor its usage, which the log tells
export function declarationTitleMessage(
    minionAction: MinionAction,
    minionName: string,
): I18NMessage {
    if (minionAction.type == MinionActionType.ActionCardFromHand) {
        return msg('log.declareCard', {
            minion: minionName,
            verb: logCardVerbMessage(minionAction.card.actionType),
            action: minionAction.card.displayName,
            usage: '',
        })
    }
    if (minionAction.type == MinionActionType.ActionInPlay && minionAction.card) {
        return msg('log.useInPlay', {
            minion: minionName,
            action: msg('log.actionOf', { card: minionAction.card.displayName }),
        })
    }
    const verb =
        logActionVerbMessage(minionAction.type) ??
        msg('log.raw', { text: actions.getVerbName(minionAction).toLowerCase() })
    return msg('log.minionAction', { minion: minionName, verb })
}

// The whole declaration of an action, worded as ActionInfos shows it : "Eulogio performs Govern
// the Unaligned ( disciplines ) X=2 on Bob". The minion's own actions are the name of the action
// as a verb : "Eulogio hunts", "Eulogio bleeds Bob". Logged again by each mutation completing it,
// its line shows the latest
export function declarationLogMessage(minionAction: MinionAction): I18NMessage {
    const minion = logCard(minionAction.actingMinion)
    const action = logActionName(minionAction)
    const target = minionAction.target ? logTarget(minionAction.target) : undefined
    if (minionAction.type == MinionActionType.ActionCardFromHand) {
        const verb = logCardVerbMessage(minionAction.card.actionType)
        const usage =
            disciplineUsesImg(minionAction.usage.disciplines ?? []) +
            actions.usageXLog(minionAction.usage)
        return target ?
                msg('log.declareCardOn', { minion, verb, action, usage, target })
            :   msg('log.declareCard', { minion, verb, action, usage })
    }
    // An action provided by a card in play is worded "Powerbase's action", it needs a verb
    if (minionAction.type == MinionActionType.ActionInPlay && minionAction.card) {
        return target ?
                msg('log.useInPlayOn', { minion, action, target })
            :   msg('log.useInPlay', { minion, action })
    }
    const verb =
        logActionVerbMessage(minionAction.type) ??
        msg('log.raw', { text: actions.getVerbName(minionAction).toLowerCase() })
    return target ?
            msg('log.minionActionOn', { minion, verb, target })
        :   msg('log.minionAction', { minion, verb })
}
