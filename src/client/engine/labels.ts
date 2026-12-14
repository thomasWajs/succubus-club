/**
 * Names for the server's ids where the table shows them : windows, actions, strikes, markers,
 * effects.
 */

import type {
    ActionKind,
    Effect,
    EffectKind,
    Marker,
    Mode,
    OptionView,
    Strike,
    StrikeKind,
    Window,
    Zone,
} from '@/client/engine/api.ts'
import type { EngineChip, EngineDecision } from '@/client/engine/types.ts'
import { t, translate } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { type I18NMessage, type I18NMessageId, msg } from '@/shared/i18n/message.ts'
import { DisciplineCode, DisciplineLevel, TurnPhase } from '@/shared/const/model.ts'
import { gameResources, getCardTranslation } from '@/shared/registries.ts'
import type { KrcgId } from '@/shared/types/gateway.ts'
import type { DisciplineUse } from '@/shared/types/state.ts'

// What the engine names with an id the catalog doesn't know ( a kind added by a newer server ) is shown
// as its id, without the underscores
const spaced = (id: string) => id.replace(/_/g, ' ')

// The Sabbat paths the engine names by id ( a vampire follows one ), by the name the catalog knows
const PATHS: Record<string, string> = {
    caine: 'Path of Caine',
    cathari: 'Path of Cathari',
    death_and_the_soul: 'Path of Death',
    power_and_the_inner_voice: 'Path of Power',
}

// The text of the button of an option : the engine's, in English, unless the client has its own.
// Every button of an option reads it here
export function engineOptionText(option: OptionView): string {
    const path = option.kind == 'follow_path' && option.value ? PATHS[option.value] : undefined
    return path ? t('engine.followThePath', { path: term('path', path) }) : (option.text ?? '')
}

// The windows of the turn's phases : their pass ends the phase
const PHASE_WINDOWS: Window[] = [
    'unlock_abilities',
    'master_phase',
    'minion_phase',
    'influence_transfers',
    'discard_phase',
]

const PASS_END: Record<TurnPhase, I18NMessageId> = {
    [TurnPhase.Unlock]: 'engine.passEnd.unlock',
    [TurnPhase.Master]: 'engine.passEnd.master',
    [TurnPhase.Minion]: 'engine.passEnd.minion',
    [TurnPhase.Influence]: 'engine.passEnd.influence',
    [TurnPhase.Discard]: 'engine.passEnd.turn',
}

// What the pass button of a decision says : "End minion" when the pass ends the phase ( the last
// phase ends the turn ), else "Pass"
export function enginePassLabel(decision: EngineDecision | null, phase: TurnPhase): string {
    const pass = decision?.options.find(option => option.kind == 'pass')
    const endsPhase =
        !!decision &&
        !!pass &&
        (PHASE_WINDOWS.includes(decision.window) ||
            (pass.effects ?? []).some(effect => effect.kind == 'end_phase'))
    return endsPhase ? t(PASS_END[phase]) : t('engine.pass')
}

// The name of a card, in the language of the reader
export function cardDisplayName(krcgId: KrcgId): string {
    return getCardTranslation(krcgId)?.name || gameResources.cardbase[krcgId]?.name || krcgId
}

// A clan the engine names by a snake_case id ( banu_haqim ) : the catalog knows it by its English name
export function engineClanName(clan: string): string {
    return term(
        'clan',
        clan
            .split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' '),
    )
}

// A window's name
const WINDOWS: Partial<Record<Window, I18NMessageId>> = {
    unlock_abilities: 'engine.windows.unlockAbilities',
    master_phase: 'engine.windows.masterPhase',
    play_terms: 'engine.windows.playTerms',
    rider_terms: 'engine.windows.riderTerms',
    phase_impulse: 'engine.windows.phaseImpulse',
    card_as_played: 'engine.windows.cardAsPlayed',
    minion_phase: 'engine.windows.minionPhase',
    action_as_announced: 'engine.windows.actionAsAnnounced',
    action_block: 'engine.windows.actionBlock',
    action_after_resolution: 'engine.windows.actionAfterResolution',
    action_would_be_successful: 'engine.windows.actionWouldBeSuccessful',
    action_blocks_declined: 'engine.windows.actionBlocksDeclined',
    action_blocked: 'engine.windows.actionBlocked',
    action_after_combat: 'engine.windows.actionAfterCombat',
    torpor_block: 'engine.windows.torporBlock',
    rescue_cost: 'engine.windows.rescueCost',
    entry_effect: 'engine.windows.entryEffect',
    resolution_choice: 'engine.windows.resolutionChoice',
    block_toll: 'engine.windows.blockToll',
    distribution: 'engine.windows.distribution',
    blood_hunt_polling: 'engine.windows.bloodHuntPolling',
    referendum_terms: 'engine.windows.referendumTerms',
    referendum_polling: 'engine.windows.referendumPolling',
    discard_down: 'engine.windows.discardDown',
    action_terms: 'engine.windows.actionTerms',
    library_search: 'engine.windows.librarySearch',
    action_exchange: 'engine.windows.actionExchange',
    draw: 'engine.windows.draw',
    bottom_cards: 'engine.windows.bottomCards',
    influence_transfers: 'engine.windows.influenceTransfers',
    discard_phase: 'engine.windows.discardPhase',
    combat_before_range: 'engine.windows.combatBeforeRange',
    combat_determine_range: 'engine.windows.combatDetermineRange',
    combat_before_strikes: 'engine.windows.combatBeforeStrikes',
    combat_strike: 'engine.windows.combatStrike',
    combat_before_resolution: 'engine.windows.combatBeforeResolution',
    combat_prevention: 'engine.windows.combatPrevention',
    combat_prevention_allocation: 'engine.windows.combatPreventionAllocation',
    combat_additional_strikes: 'engine.windows.combatAdditionalStrikes',
    combat_press: 'engine.windows.combatPress',
    combat_end_of_round: 'engine.windows.combatEndOfRound',
}

// The step of a combat a window is, as a title shows it : the combat is already said around it
const COMBAT_STEPS: Partial<Record<Window, I18NMessageId>> = {
    combat_before_range: 'engine.combat.steps.beforeRange',
    combat_determine_range: 'engine.combat.steps.range',
    combat_before_strikes: 'engine.combat.steps.beforeStrikes',
    combat_strike: 'engine.combat.steps.strike',
    combat_before_resolution: 'engine.combat.steps.beforeResolution',
    combat_prevention: 'engine.combat.steps.prevention',
    combat_prevention_allocation: 'engine.combat.steps.preventionAllocation',
    combat_additional_strikes: 'engine.combat.steps.additionalStrikes',
    combat_press: 'engine.combat.steps.press',
    combat_end_of_round: 'engine.combat.steps.endOfRound',
}

// An action's name
const ACTIONS: Partial<Record<ActionKind, I18NMessageId>> = {
    bleed: 'engine.actions.bleed',
    hunt: 'engine.actions.hunt',
    leave_torpor: 'engine.actions.leaveTorpor',
    rescue: 'engine.actions.rescue',
    diablerie: 'engine.actions.diablerie',
    employ: 'engine.actions.employ',
    recruit: 'engine.actions.recruit',
    political: 'engine.actions.political',
    card: 'engine.actions.action',
    burn_card: 'engine.actions.burnCard',
    steal_card: 'engine.actions.stealCard',
    equip: 'engine.actions.equip',
    equip_from: 'engine.actions.equipFrom',
    equip_found: 'engine.actions.equipFound',
    ability: 'engine.actions.action',
    become_anarch: 'engine.actions.becomeAnarch',
    red_list_hunt: 'engine.actions.redListHunt',
    power: 'engine.actions.power',
    burn_imbued: 'engine.actions.burnImbued',
}

// As a message, for what is kept and shown later : the language may change meanwhile
export function engineWindowMessage(w: Window): I18NMessage {
    const id = WINDOWS[w]
    return id ? msg(id) : msg('log.raw', { text: spaced(w) })
}

export function engineWindowName(w: Window): string {
    return translate(engineWindowMessage(w))
}

// The step of the combat a window is, null for a window that is not one of its steps
export function engineCombatStepName(w: Window): string | null {
    const id = COMBAT_STEPS[w]
    return id ? t(id) : null
}

export function engineActionName(a: ActionKind): string {
    const id = ACTIONS[a]
    return id ? t(id) : spaced(a)
}

// A strike's name
const STRIKES: Partial<Record<StrikeKind, I18NMessageId>> = {
    hand: 'engine.strikes.hand',
    melee: 'engine.strikes.melee',
    dodge: 'engine.strikes.dodge',
    combat_ends: 'engine.strikes.combatEnds',
    damage: 'engine.strikes.damage',
    steal_blood: 'engine.strikes.stealBlood',
    torpor_or_burn: 'engine.strikes.torporOrBurn',
    torpor: 'engine.strikes.torpor',
    burn_weapon: 'engine.strikes.burnWeapon',
    burn_equipment: 'engine.strikes.burnEquipment',
    ranged_burn_equipment: 'engine.strikes.rangedBurnEquipment',
    corrupt: 'engine.strikes.corrupt',
    card_effect: 'engine.strikes.cardEffect',
    steal_weapon: 'engine.strikes.stealWeapon',
    burn_life: 'engine.strikes.burnLife',
    steal_equipment: 'engine.strikes.stealEquipment',
    steal_minion: 'engine.strikes.stealMinion',
    unknown: 'engine.strikes.unknown',
}

// A declared strike as the combat panel shows it : its card ( a weapon ) or kind, then what it
// deals ( 'hands (3)', 'hands (1 agg)', 'Sniper Rifle (2 ranged)' )
export function engineStrikeName(strike: Strike): string {
    const kindId = STRIKES[strike.kind]
    const card = strike.card != null ? String(strike.card) : undefined
    const name =
        (card && gameResources.cardbase[card] ? cardDisplayName(card) : undefined) ??
        (kindId ? t(kindId) : spaced(strike.kind))
    const deals = [
        strike.n != null ? `${strike.n}` : undefined,
        strike.aggravated ? t('engine.strikeDeals.aggravated') : undefined,
        strike.ranged ? t('engine.strikeDeals.ranged') : undefined,
    ].filter(part => part != undefined)
    return deals.length > 0 ? `${name} (${deals.join(' ')})` : name
}

// What an effect is called, once it is told by its amount ( "+1 stealth" ) or alone ( "lock" )
const EFFECTS: Partial<Record<EffectKind, I18NMessageId>> = {
    pool: 'engine.effects.pool',
    blood: 'engine.effects.blood',
    counters: 'engine.effects.counters',
    transfers: 'engine.effects.transfers',
    damage: 'engine.effects.damage',
    strength: 'engine.effects.strength',
    stealth: 'engine.effects.stealth',
    intercept: 'engine.effects.intercept',
    bleed: 'engine.effects.bleed',
    prevent: 'engine.effects.prevent',
    press: 'engine.effects.press',
    maneuver: 'engine.effects.maneuver',
    range: 'engine.effects.range',
    end_combat: 'engine.effects.endCombat',
    enter_combat: 'engine.effects.enterCombat',
    burn: 'engine.effects.burn',
    lock: 'engine.effects.lock',
    unlock: 'engine.effects.unlock',
    steal: 'engine.effects.steal',
    draw: 'engine.effects.draw',
    discard: 'engine.effects.discard',
    search: 'engine.effects.search',
    votes: 'engine.effects.votes',
    cancel: 'engine.effects.cancel',
    hand_size: 'engine.effects.handSize',
    corruption: 'engine.effects.corruption',
    life: 'engine.effects.life',
    immune: 'engine.effects.immune',
    move: 'engine.effects.move',
    fails: 'engine.effects.fails',
    hunt: 'engine.effects.hunt',
    end_phase: 'engine.effects.endPhase',
    block: 'engine.effects.block',
    unknown: 'engine.effects.unknown',
}

function effectName(kind: EffectKind): string {
    const id = EFFECTS[kind]
    return id ? t(id) : spaced(kind)
}

// The effects told by their amount ( "+1 stealth", "−1 blood" )
const COUNTED = new Set<EffectKind>([
    'stealth',
    'intercept',
    'bleed',
    'strength',
    'votes',
    'pool',
    'blood',
    'life',
    'damage',
    'prevent',
    'press',
    'maneuver',
    'draw',
    'discard',
    'transfers',
    'counters',
    'hand_size',
    'corruption',
])
// Effects the line says otherwise, or that say nothing more ( an action declared, a card kept )
const UNTOLD = new Set(['action', 'referendum', 'keep', 'role', 'cost'])

function signed(n: number) {
    return n > 0 ? `+${n}` : `−${-n}`
}

export function engineEffectsText(effects: Effect[] | null | undefined): string {
    return (effects ?? [])
        .filter(effect => !effect.cost && !UNTOLD.has(effect.kind))
        .map(effect => {
            const name = effectName(effect.kind)
            if (effect.kind == 'burn' && effect.detail == 'all_boons') {
                return t('engine.effects.burnAllBoons')
            }
            if (COUNTED.has(effect.kind) && effect.n != null) {
                return `${effect.x ? `${signed(effect.n)}X` : signed(effect.n)} ${name}`
            }
            if (effect.kind == 'strike' && effect.strike) {
                return engineStrikeName(effect.strike)
            }
            return name
        })
        .join(', ')
}

// A mode's printed tags : its Disciplines ( 'dom' basic, 'DOM' superior ), its card type ( 'COMBAT' )
export function engineModeTags(mode: Mode | null | undefined): string[] {
    const tags = (mode?.disciplines ?? []).map(d =>
        d.superior ? d.discipline.toUpperCase() : d.discipline,
    )
    if (mode?.card_type) {
        const type = term('cardType', mode.card_type)
        tags.push(
            type == mode.card_type ?
                mode.card_type.replace(/_/g, '').toUpperCase()
            :   type.toUpperCase(),
        )
    }
    return tags
}

// A mode's Disciplines as SC's uses ( level inferior or superior )
export function engineModeAsDisciplineUses(mode: Mode | null | undefined): DisciplineUse[] {
    return (mode?.disciplines ?? [])
        .filter(d => DisciplineCode[d.discipline])
        .map(d => ({
            discipline: DisciplineCode[d.discipline],
            level: d.superior ? DisciplineLevel.SUPERIOR : DisciplineLevel.INFERIOR,
        }))
}

/**
 * A minion's markers as the table shows them : a counted kind ( hostage, nightmare, torture,
 * a lasting effect's counters ) as a chip, its count on it and its name on hover ; any other
 * mark ( disease, a contested title, expelled, a lasting effect without counters ) as a short
 * label. Corruption is SC's green counter, neither.
 */

// A marker's name, as the engine tells it ( its count in it : "2 hostage counters", "Expelled" )
function markerName(marker: Marker): string {
    const text = marker.text ?? marker.kind.replace(/_/g, ' ')
    return text.charAt(0).toUpperCase() + text.slice(1)
}

// A minion's markers, split : the chips, the labels
export function engineMinionMarkers(markers: Marker[]): { chips: EngineChip[]; labels: string[] } {
    const chips: EngineChip[] = []
    const labels: string[] = []
    for (const marker of markers) {
        const n = marker.n ?? 0
        if (marker.kind == 'corruption') {
            continue
        }
        if (
            n > 0 &&
            (marker.kind == 'hostage' ||
                marker.kind == 'nightmare' ||
                marker.kind == 'torture' ||
                marker.kind == 'effect')
        ) {
            chips.push({ kind: marker.kind, n, name: markerName(marker) })
        } else {
            // A count with no chip of its own ( taint ) : in the label
            labels.push(markerName(marker))
        }
    }
    return { chips, labels }
}

// A zone looked at ( a `looked` event ) : the title says whose it is, a whole sentence each ; no zone,
// the hand
const LOOKED: Record<
    'hand' | 'library' | 'crypt' | 'uncontrolled',
    { own: I18NMessageId; other: I18NMessageId }
> = {
    hand: { own: 'engine.looked.own.hand', other: 'engine.looked.other.hand' },
    library: { own: 'engine.looked.own.library', other: 'engine.looked.other.library' },
    crypt: { own: 'engine.looked.own.crypt', other: 'engine.looked.other.crypt' },
    uncontrolled: {
        own: 'engine.looked.own.uncontrolled',
        other: 'engine.looked.other.uncontrolled',
    },
}

// The look shown until closed, as a title : "The top of Ada's library", "Your hand"
export function engineLookedName(looked: {
    name: string
    zone: Zone | null
    own: boolean
}): string {
    const zone =
        looked.zone == 'library' || looked.zone == 'crypt' || looked.zone == 'uncontrolled' ?
            looked.zone
        :   'hand'
    return looked.own ? t(LOOKED[zone].own) : t(LOOKED[zone].other, { player: looked.name })
}
