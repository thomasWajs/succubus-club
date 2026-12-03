import { t } from '@/client/i18n/index.ts'
import {
    cardVerbId,
    MINION_ACTION_NAME_IDS,
    MINION_ACTION_VERB_IDS,
} from '@/shared/i18n/gameMessages.ts'
import type { LibraryCardType } from '@/shared/const/model.ts'
import { type MinionAction, MinionActionType } from '@/shared/types/state.ts'

/**
 * The game's own wording, in the language of the interface : names of actions and verbs of card
 * types. The English wording stays in the shared constants, which the game logic reads.
 */

/** "Leave torpor" */
export function minionActionName(type: MinionActionType): string {
    return t(MINION_ACTION_NAME_IDS[type])
}

/** The action as the verb of a sentence ( "Leaves torpor" ) ; an action card keeps its name */
export function minionActionVerb(action: MinionAction): string {
    const id = MINION_ACTION_VERB_IDS[action.type]
    if (id) {
        return t(id)
    }
    return action.type === MinionActionType.ActionCardFromHand ?
            action.card.displayName
        :   minionActionName(action.type)
}

/** Verb of a card played as an action : "Recruits" for an ally, "Plays" when it has none */
export function cardActionVerb(card: { actionType?: LibraryCardType }): string {
    return t(cardVerbId(card.actionType))
}
