import {
    ActionVerb,
    LibraryCardType,
    MainMarkers,
    RegionName,
    TurnPhase,
} from '@/shared/const/model.ts'
import { type I18NMessage, type I18NMessageId, msg } from '@/shared/i18n/message.ts'
import { termId } from '@/shared/i18n/termKey.ts'
import { CardBaseAttribute, MinionActionType } from '@/shared/types/state.ts'

/**
 * Messages standing for the game's own wording ( names of actions, verbs of card types ).
 *
 * The English wording stays in `MinionActionNames` and `ActionVerb`, which the game logic reads ;
 * these tables give the matching catalog ids, so the display and the log can translate them.
 */

/** Name of a minion's own action : "Leave torpor" */
export const MINION_ACTION_NAME_IDS: Record<MinionActionType, I18NMessageId> = {
    [MinionActionType.Bleed]: 'actionName.bleed',
    [MinionActionType.Hunt]: 'actionName.hunt',
    [MinionActionType.LeaveTorpor]: 'actionName.leaveTorpor',
    [MinionActionType.RescueFromTorpor]: 'actionName.rescueFromTorpor',
    [MinionActionType.Diablerize]: 'actionName.diablerize',
    [MinionActionType.BecomeAnarch]: 'actionName.becomeAnarch',
    [MinionActionType.ActionCardFromHand]: 'actionName.actionCardFromHand',
    [MinionActionType.ActionInPlay]: 'actionName.actionInPlay',
}

/** The same action as the verb of a sentence : "Leaves torpor". Only the minion's own actions. */
export const MINION_ACTION_VERB_IDS: Partial<Record<MinionActionType, I18NMessageId>> = {
    [MinionActionType.Bleed]: 'actionVerb.bleed',
    [MinionActionType.Hunt]: 'actionVerb.hunt',
    [MinionActionType.LeaveTorpor]: 'actionVerb.leaveTorpor',
    [MinionActionType.RescueFromTorpor]: 'actionVerb.rescueFromTorpor',
    [MinionActionType.Diablerize]: 'actionVerb.diablerize',
    [MinionActionType.BecomeAnarch]: 'actionVerb.becomeAnarch',
}

/** Verb of the type of an action card : "Recruits" for an ally */
const CARD_VERB_IDS: Record<keyof typeof ActionVerb, I18NMessageId> = {
    [LibraryCardType.Action]: 'cardVerb.action',
    [LibraryCardType.PoliticalAction]: 'cardVerb.politicalAction',
    [LibraryCardType.Ally]: 'cardVerb.ally',
    [LibraryCardType.Equipment]: 'cardVerb.equipment',
    [LibraryCardType.Retainer]: 'cardVerb.retainer',
}

/**
 * Id of the verb of a card type. A type with no dedicated verb ( modifiers, reactions ) reads
 * "Plays".
 */
export function cardVerbId(type: string | undefined): I18NMessageId {
    return (type && CARD_VERB_IDS[type as keyof typeof CARD_VERB_IDS]) || 'cardVerb.plays'
}

const REGION_IDS: Record<RegionName, I18NMessageId> = {
    [RegionName.Library]: 'terms.region.library',
    [RegionName.Crypt]: 'terms.region.crypt',
    [RegionName.AshHeap]: 'terms.region.ash_heap',
    [RegionName.Removed]: 'terms.region.removed',
    [RegionName.Hand]: 'terms.region.hand',
    [RegionName.Uncontrolled]: 'terms.region.uncontrolled',
    [RegionName.Torpor]: 'terms.region.torpor',
    [RegionName.Ready]: 'terms.region.ready',
    [RegionName.Limbo]: 'terms.region.limbo',
    [RegionName.Table]: 'terms.region.table',
}

/** The name of a region, as a parameter of a message */
export function regionMessage(name: RegionName): I18NMessage {
    return msg(REGION_IDS[name])
}

/**
 * The game log words the actions in lowercase sentences ( "Eulogio bleeds Bob", "End hunt" ) : its
 * own ids, so each language words them as it needs.
 */

const LOG_ACTION_NAME_IDS: Partial<Record<MinionActionType, I18NMessageId>> = {
    [MinionActionType.Bleed]: 'log.actionName.bleed',
    [MinionActionType.Hunt]: 'log.actionName.hunt',
    [MinionActionType.LeaveTorpor]: 'log.actionName.leaveTorpor',
    [MinionActionType.RescueFromTorpor]: 'log.actionName.rescueFromTorpor',
    [MinionActionType.Diablerize]: 'log.actionName.diablerize',
    [MinionActionType.BecomeAnarch]: 'log.actionName.becomeAnarch',
}

const LOG_ACTION_VERB_IDS: Partial<Record<MinionActionType, I18NMessageId>> = {
    [MinionActionType.Bleed]: 'log.actionVerb.bleed',
    [MinionActionType.Hunt]: 'log.actionVerb.hunt',
    [MinionActionType.LeaveTorpor]: 'log.actionVerb.leaveTorpor',
    [MinionActionType.RescueFromTorpor]: 'log.actionVerb.rescueFromTorpor',
    [MinionActionType.Diablerize]: 'log.actionVerb.diablerize',
    [MinionActionType.BecomeAnarch]: 'log.actionVerb.becomeAnarch',
}

const LOG_CARD_VERB_IDS: Record<keyof typeof ActionVerb, I18NMessageId> = {
    [LibraryCardType.Action]: 'log.cardVerb.action',
    [LibraryCardType.PoliticalAction]: 'log.cardVerb.politicalAction',
    [LibraryCardType.Ally]: 'log.cardVerb.ally',
    [LibraryCardType.Equipment]: 'log.cardVerb.equipment',
    [LibraryCardType.Retainer]: 'log.cardVerb.retainer',
}

/** A minion's own action, as a noun of a log sentence : "bleed". Null for the other actions. */
export function logActionNameMessage(type: MinionActionType): I18NMessage | null {
    const id = LOG_ACTION_NAME_IDS[type]
    return id ? msg(id) : null
}

/** A minion's own action, as the verb of a log sentence : "bleeds". Null for the other actions. */
export function logActionVerbMessage(type: MinionActionType): I18NMessage | null {
    const id = LOG_ACTION_VERB_IDS[type]
    return id ? msg(id) : null
}

/** The verb of the type of an action card, in a log sentence : "recruits" */
export function logCardVerbMessage(type: string | undefined): I18NMessage {
    const id = type && LOG_CARD_VERB_IDS[type as keyof typeof LOG_CARD_VERB_IDS]
    return msg(id || 'log.cardVerb.plays')
}

const LOG_ATTRIBUTE_IDS: Record<string, I18NMessageId> = {
    [CardBaseAttribute.Bleed]: 'log.detail.bleed',
    [CardBaseAttribute.Stealth]: 'log.detail.stealth',
    [CardBaseAttribute.Intercept]: 'log.detail.intercept',
    [CardBaseAttribute.Strength]: 'log.detail.strength',
    [CardBaseAttribute.Hunt]: 'log.detail.hunt',
    [CardBaseAttribute.Vote]: 'log.detail.vote',
    [CardBaseAttribute.Ballot]: 'log.detail.ballot',
}

/** An attribute of a card or of an action, in a log sentence or as the label of a detail : "bleed" */
export function logAttributeMessage(attribute: string): I18NMessage {
    const id = LOG_ATTRIBUTE_IDS[attribute]
    return id ? msg(id) : msg('log.raw', { text: attribute })
}

const PHASE_IDS: Record<string, I18NMessageId> = {
    [TurnPhase.Unlock]: 'terms.phase.unlock',
    [TurnPhase.Master]: 'terms.phase.master',
    [TurnPhase.Minion]: 'terms.phase.minion',
    [TurnPhase.Influence]: 'terms.phase.influence',
    [TurnPhase.Discard]: 'terms.phase.discard',
}

/** The name of a turn phase, as a parameter of a message */
export function phaseMessage(phase: string): I18NMessage {
    const id = PHASE_IDS[phase]
    return id ? msg(id) : msg('log.raw', { text: phase })
}

/**
 * A marker on a card : the sect, trait or path markers have a name in the catalog, any other is
 * text the player typed and stays as it is.
 */
export function markerMessage(marker: string): I18NMessage {
    // The built-in markers are known from the code : the English catalog can't be read here, the
    // browser build compiles it into functions
    const categories = { Sect: 'sect', Trait: 'trait', Path: 'path' } as const
    for (const [group, category] of Object.entries(categories) as [
        keyof typeof categories,
        (typeof categories)[keyof typeof categories],
    ][]) {
        if (MainMarkers[group].some(builtin => builtin === marker)) {
            return msg(termId(category, marker) as I18NMessageId)
        }
    }
    return msg('log.raw', { text: marker })
}

const ATTRIBUTE_IDS: Record<CardBaseAttribute, I18NMessageId> = {
    [CardBaseAttribute.Bleed]: 'attributes.bleed',
    [CardBaseAttribute.Stealth]: 'attributes.stealth',
    [CardBaseAttribute.Intercept]: 'attributes.intercept',
    [CardBaseAttribute.Strength]: 'attributes.strength',
    [CardBaseAttribute.Hunt]: 'attributes.hunt',
    [CardBaseAttribute.Vote]: 'attributes.votes',
    [CardBaseAttribute.Ballot]: 'attributes.ballots',
}

/** The name of a card attribute, as a parameter of a message */
export function attributeMessage(attribute: CardBaseAttribute): I18NMessage {
    return msg(ATTRIBUTE_IDS[attribute])
}
