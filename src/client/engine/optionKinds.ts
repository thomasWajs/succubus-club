/**
 * What the table does with each kind of option the engine offers ( OptionKind ) : how it is
 * answered, which card or Methuselah its fields name, the label of its button on a card. A kind the
 * engine adds fails to compile here until it is classified.
 */

import type { OptionKind, OptionView } from '@/client/engine/api.ts'
import { t } from '@/client/i18n/index.ts'

/**
 * How the user answers an option, where the table shows it :
 * - use : a click on the card played or used ( or on the minion who does )
 * - pick : a card of the table glows as a candidate, a click picks it
 * - search : the zone searched glows, its cards of that name are candidates
 * - discard : a card of hand, a pick outside the discard phase, else its own move
 * - combat : a button of the combat's panel
 * - actionButton : a button beside the pass in the action's panel
 * - methuselahVote : a button beside "All my votes", the vote of no minion
 * - edge : the Edge glows
 * - tableMove : SC's own move on the table ( dragging blood )
 * - actor : a click on the minion who acts, in its menu
 * - minion : a button on the minion the option is about
 * - pass : the pass of the action's or referendum's panel
 * - allocation : the allocation's panel
 * - xStepper : the stepper of X
 * - handCard : the button of the hand card it is about
 * - button : a button of the central box, unless its card answers it ( `onCard` )
 */
export type OptionAnswer =
    | 'use'
    | 'pick'
    | 'search'
    | 'discard'
    | 'combat'
    | 'actionButton'
    | 'methuselahVote'
    | 'edge'
    | 'tableMove'
    | 'actor'
    | 'minion'
    | 'pass'
    | 'allocation'
    | 'xStepper'
    | 'handCard'
    | 'button'

/**
 * Which role of the option holds what its fields name, when it is not the default :
 * - minionActs : the actor is the minion whose menu holds it
 * - minionTarget : the minion chosen is its target
 * - cardTarget : the card chosen is its target
 * - uncontrolled : the card or uncontrolled vampire a transfer or an allocation goes to is its card
 */
export type OptionNaming = 'minionActs' | 'minionTarget' | 'cardTarget' | 'uncontrolled'

type KindInfo = {
    answer?: OptionAnswer // button when missing
    naming?: OptionNaming
    // The short label of the button on the card the option is about ( SC's floating actions )
    onCard?: (option: OptionView) => string
}

const KINDS: Record<OptionKind, KindInfo> = {
    pass: { answer: 'pass' },
    edge_pool: { answer: 'edge' },
    pay_contest: { onCard: () => t('engine.onCard.payToContest') },
    yield_contest: { onCard: () => t('engine.onCard.yield') },
    play: { answer: 'use' },
    use_ability: { answer: 'use' },
    resolve_rider: { onCard: () => t('engine.onCard.resolve') },
    resolve_printed: { onCard: () => t('engine.onCard.resolve') },
    // A card in play burned to pay ( Spectral Servitor, a Blood Doll )
    burn_in_play: { onCard: () => t('engine.onCard.burn') },
    burn_pool: {},
    burn_blood_from: { onCard: () => t('engine.onCard.burnBlood') },
    set_x: { answer: 'xStepper' },
    discard: { answer: 'discard' },
    find_card: { answer: 'search' },
    take_from: { answer: 'search' },
    slot: { answer: 'pick', naming: 'uncontrolled' },
    ash_vampire: { answer: 'search' },
    draw_library: {},
    // A card drawn from a card in play instead of the library
    draw_stored: { answer: 'pick', onCard: option => option.text ?? t('engine.onCard.draw') },
    bottom: { answer: 'handCard' },
    take_equipment: { answer: 'pick' },
    take_action: { answer: 'actor', naming: 'minionActs' },
    declare_block: { answer: 'minion' },
    pay_rescue: {},
    cast_votes: { answer: 'minion' },
    cast_edge: { answer: 'methuselahVote' },
    cast_card_vote: { answer: 'methuselahVote' },
    burn_for_vote: { answer: 'handCard' },
    allocate_to: { answer: 'allocation' },
    choose_seat: {},
    choose_minion: { answer: 'pick', naming: 'minionTarget' },
    choose_clan: {},
    choose_circle: {},
    choose_discipline: {},
    choose_card: { answer: 'pick', naming: 'cardTarget' },
    allocate_to_card: { answer: 'allocation', naming: 'uncontrolled' },
    transfer: { answer: 'tableMove', naming: 'uncontrolled' },
    withdraw: { answer: 'tableMove', naming: 'uncontrolled' },
    draw_crypt: { answer: 'actionButton' },
    influence_out: { answer: 'tableMove', naming: 'uncontrolled' },
    merge: { naming: 'uncontrolled' },
    hand_strike: { answer: 'combat' },
    use_maneuver: { answer: 'combat' },
    use_press: { answer: 'combat' },
    use_prevent: { answer: 'combat' },
    pay_block_toll: { answer: 'actionButton' },
    pay_to_cancel: {},
    strike_combat_ends: { answer: 'combat' },
    // A strike from a card is a pick, a strike chosen by name a combat button
    round_strike: { answer: 'pick' },
    take_damage_after_resolution: { answer: 'combat' },
    committed_strike: { answer: 'combat' },
    burn_weapon_strike: { onCard: () => t('engine.onCard.burnToStrike') },
    employ_from_hand: { answer: 'search' },
    burn_blood_for_intercept: { onCard: () => t('engine.onCard.plusIntercept') },
    unlock_for_blood: { onCard: () => t('engine.onCard.burnBloodToUnlock') },
    unlock_infernal: { onCard: () => t('engine.onCard.unlockInfernal') },
    continue_action: { answer: 'combat' },
    gain_strength: { answer: 'combat' },
    burn_blood_to_avoid: { answer: 'combat' },
    burn_corruption_to_fail: { onCard: () => t('engine.onCard.blockFails') },
    burn_corruption_to_unlock: { onCard: () => t('engine.onCard.unlock') },
    diablerise: { answer: 'combat' },
    cancel_combat: { answer: 'combat' },
    name_card: {},
    withdraw_from_game: {},
    follow_path: {},
    skip_turn: {},
    torpor_after_resolution: {},
    meet_as: {},
    end_combat: {},
    cast_granted_votes: { answer: 'methuselahVote' },
    version: {},
    unknown: {},
}

export function optionAnswer(option: OptionView): OptionAnswer {
    return KINDS[option.kind].answer ?? 'button'
}

export function optionNaming(option: OptionView): OptionNaming | undefined {
    return KINDS[option.kind].naming
}

/**
 * The blood an ability moves onto ( + ) or off ( - ) the vampire it is on, 0 for none : told by the
 * option, or by the effects of the ability on its host ( Vessel's ). A cost paid in blood is not
 * one : it has its own button on the card.
 */
export function abilityBlood(option: OptionView): number {
    if (option.blood) {
        return option.blood
    }
    if (option.kind != 'use_ability') {
        return 0
    }
    return (option.effects ?? []).reduce(
        (sum, effect) =>
            effect.kind == 'blood' && effect.on == 'host' && !effect.cost && !effect.x ?
                sum + (effect.n ?? 0)
            :   sum,
        0,
    )
}

/**
 * The label of the button on the card an option is about, or null when the option is not answered
 * there.
 */
export function onCardLabel(option: OptionView): string | null {
    return KINDS[option.kind].onCard?.(option) ?? null
}
