/**
 * The table as the interface of a game with the rules engine ( GameType.Engine ).
 *
 * The engine's options are whole combinations : a card, played in a mode, by a
 * minion, on a target. The table shows what can be used : the cards that can be
 * played or used ( the ability of a card in play, the action it grants ) and
 * the minions that can act glow, and so do the cards a decision picks among. A click keeps the options about that card, then what still
 * differs among them is asked in table order : the card ( when a minion was
 * clicked : what it plays ), the minion playing it, the Disciplines and level
 * ( chips ), the target. The candidates of each step glow ; a choice that is not a
 * card of the table is a button, in a box shown from where the choice started.
 * Once a single option is left, it is taken. Escape or a right click cancels.
 *
 * A minion that can take an action opens SC's own menu of actions instead
 * ( see engineMinionMenuOptions ), its entries narrowed to what the engine offers.
 */

import { computed } from 'vue'
import { Card, LibraryCard } from '@/shared/model/Card.ts'
import { Player } from '@/shared/model/Player.ts'
import type { ActionKind, OptionView, Target, Window as EngineWindow } from '@/client/engine/api.ts'
import {
    engineActionName,
    engineEffectsText,
    engineModeTags,
    engineOptionText,
} from '@/client/engine/labels.ts'
import type {
    EngineHighlight,
    EngineMinionMenuEntry,
    EngineStagingChoice,
    EngineStagingSource,
    EngineStagingStep,
    EngineStagingView,
} from '@/client/engine/types.ts'
import { t } from '@/client/i18n/index.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import {
    engineAlikeCards,
    engineCanInfluence,
    engineCard,
    engineChooseOption,
    engineOptionCards,
    engineRoles,
    engineSession,
    engineTarget,
    engineZoneRegion,
} from '@/client/engine/session.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { Colors } from '@/client/colors.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import Phaser from 'phaser'
import { onCardLabel, optionAnswer } from '@/client/engine/optionKinds.ts'
import { sameCard } from '@/client/engine/gestures.ts'
import { engineShownPending } from '@/client/engine/heldPending.ts'
import { getCardRectangle } from '@/client/game/utils.ts'

function overlappingCards(card: Card): Card[] {
    const rectangle = getCardRectangle(card)
    return card.region.cards.filter(
        other =>
            other.oid != card.oid &&
            Phaser.Geom.Rectangle.Overlaps(rectangle, getCardRectangle(other)),
    )
}

// The decisions that pick a card of the table : the card glows as a candidate, a click picks it
// ( draw_stored : a card drawn from a card in play instead of the library, Shilmulo Tarot : the
// card glows, a click lists its cards )
export function isPick(option: OptionView): boolean {
    const answer = optionAnswer(option)
    return (
        // A strike by name is a combat button
        (answer == 'pick' && (option.kind != 'round_strike' || !!option.card)) ||
        // A card discarded from hand for an effect ( an exchange, a cost ) : not the discard
        // phase's, answered by the burn button of the card
        (answer == 'discard' && useEngineStore().pending?.window != 'discard_phase')
    )
}

// The cards chosen by name in a zone ( a library or ash heap search, a vampire in the ash heap,
// a card employed from hand ) : the zone glows, its cards of that name are candidates
function isSearch(option: OptionView): boolean {
    return optionAnswer(option) == 'search'
}

function searchCards(option: OptionView): Card[] {
    const id = option.card?.id
    if (!isSearch(option) || id == null) {
        return []
    }
    const region = engineZoneRegion(option.zone)
    return region ? region.cards.filter(card => card.krcgId == String(id)) : []
}

// The stacks a draw is offered from now ( the library, the crypt ) : they glow, a click draws
export const engineDrawnRegions = computed((): AnyCardRegion[] => {
    const pending = engineShownPending()
    if (!pending) {
        return []
    }
    const regions: AnyCardRegion[] = []
    for (const [kind, zone] of [
        ['draw_library', 'library'],
        ['draw_crypt', 'crypt'],
    ] as const) {
        const region =
            pending.options.some(o => o.kind == kind) ?
                engineZoneRegion({ seat: pending.seat, zone })
            :   undefined
        if (region) {
            regions.push(region)
        }
    }
    return regions
})

// The regions searched now : they glow, a click on them opens them
export const engineSearchedRegions = computed((): AnyCardRegion[] => {
    const regions: AnyCardRegion[] = []
    for (const option of engineShownPending()?.options ?? []) {
        const region = searchCards(option).length > 0 ? engineZoneRegion(option.zone) : undefined
        if (region && !regions.includes(region)) {
            regions.push(region)
        }
    }
    return regions
})

// An option a click on its card starts : a card played from hand, the ability of a card in play
// ( what it grants : an action to burn or steal it, an equip, a tap ). A vampire's own ability
// is the vampire's, which acts ( see engineMinionMenuOptions ). A Sabbat vampire following one of
// the four paths is one too : its paths are one entry, not four buttons
function isUse(option: OptionView): boolean {
    return (
        option.kind == 'play' ||
        option.kind == 'follow_path' ||
        (option.kind == 'use_ability' && !!option.card)
    )
}

// A vampire's own ability ( its card text ), during a combat or an action : a card of the
// central box, as a card in play's is ( Flávio Gonçalves's dodge, Abaddon's maneuver ). Out of
// them, the minion's menu holds it
function isOwnAbility(option: OptionView): boolean {
    return (
        option.kind == 'use_ability' &&
        !option.card &&
        (!!useEngineStore().pending?.combat || !!useGameStateStore().action)
    )
}

// The card of the table an option is about : the card played or used, the minion acting, the
// card picked
function cardOf(option: OptionView): Card | undefined {
    return engineOptionCards(option)[0]
}

// The minion playing a card or using an ability
function actorOf(option: OptionView): Card | undefined {
    return option.kind == 'play' || option.kind == 'use_ability' ?
            engineRoles(option).actor
        :   undefined
}

// The copies alike to a card ( itself included ) : the engine offers one choice for the copies of
// a card in hand ( or stored on the same card ), about the first. Any of them stands for it
function alike(card: Card | undefined): Card[] {
    return card ? engineAlikeCards(card) : []
}

// The card is this one, or a copy alike
function isAlike(a: Card | undefined, b: Card | undefined) {
    return !!a && !!b && (a.oid == b.oid || alike(a).some(card => card.oid == b.oid))
}

function targetKey(target: Target | null | undefined): string {
    return target ? JSON.stringify(target) : 'none'
}

function pendingOptions(): OptionView[] {
    return useEngineStore().pending?.options ?? []
}

function stagedOptions(): OptionView[] {
    const indexes = new Set(useEngineStore().staging ?? [])
    return pendingOptions().filter(option => indexes.has(option.index))
}

function group(
    options: OptionView[],
    keyOf: (option: OptionView) => string,
    describe: (option: OptionView) => { card?: Card; label: string },
): EngineStagingChoice[] {
    const choices = new Map<string, EngineStagingChoice>()
    for (const option of options) {
        const key = keyOf(option)
        const choice = choices.get(key)
        if (choice) {
            choice.options.push(option)
        } else {
            choices.set(key, { key, options: [option], ...describe(option) })
        }
    }
    return [...choices.values()]
}

function modeLabel(option: OptionView): string {
    const tags = engineModeTags(option.mode)
    return tags.length > 0 ? tags.map(tag => `[${tag}]`).join('') : (option.text ?? '')
}

// What one of a card's abilities does : what sets it apart from the others ( War Ghoul's rush :
// "enter combat" ), its action, else its number
function abilityLabel(option: OptionView): string {
    const apart = option.apart ?? []
    const action = apart.find(effect => effect.kind == 'action' && !!effect.action)?.action
    return (
        engineEffectsText(apart) ||
        (action ? engineActionName(action) : t('engine.abilityN', { n: (option.ability ?? 0) + 1 }))
    )
}

// A target : a Methuselah by name, a card of the table by its option's text ( it glows too )
function targetLabel(option: OptionView): string {
    const target = option.target?.kind == 'seat' ? engineTarget(option.target) : undefined
    return target?.name ?? option.text ?? ''
}

// The card of the table a target is : a minion, a card in play, a vampire in the uncontrolled
// region ( Govern the Unaligned, Enchant Kindred at superior )
function targetCard(option: OptionView): Card | undefined {
    const target = engineRoles(option).target
    return target instanceof Card ? target : undefined
}

/**
 * What the choice under way asks next : the first of its card, the minion
 * playing it, its mode, its target that differs among the options left.
 */
function stagingStep(options: OptionView[]): EngineStagingStep {
    const cards = group(
        options,
        option => cardOf(option)?.oid ?? 'none',
        option => {
            const card = cardOf(option)
            return { card, label: card?.displayName ?? option.text ?? '' }
        },
    )
    if (cards.length > 1) {
        return { ask: 'card', choices: cards }
    }
    // Which of the card's abilities, before who uses it : an ability with no actor ( War Ghoul's
    // location burn, beside its rush ) is not a minion's to pick
    const abilities = group(
        options,
        option => (option.kind == 'use_ability' ? String(option.ability ?? 'none') : 'none'),
        option => ({ label: abilityLabel(option) }),
    )
    if (abilities.length > 1) {
        return { ask: 'ability', choices: abilities }
    }
    const actors = group(
        options,
        option => String(option.actor ?? 'none'),
        option => {
            const card = engineCard(option.actor)
            return { card, label: card?.displayName ?? t('engine.yourMethuselah') }
        },
    )
    if (actors.length > 1) {
        return { ask: 'actor', choices: actors }
    }
    // By printed line : a line the engine splits ( by target, by effect ) is one choice of
    // Disciplines, the target or what the mode does asked next
    const modes = group(
        options,
        option => String(option.mode?.line ?? option.mode?.index ?? 'none'),
        option => ({ label: modeLabel(option) }),
    )
    if (modes.length > 1) {
        return { ask: 'mode', choices: modes }
    }
    const targets = group(
        options,
        option => targetKey(option.target),
        option => ({ card: targetCard(option), label: targetLabel(option) }),
    )
    if (targets.length > 1) {
        return { ask: 'target', choices: targets }
    }
    // Options alike in all of this : by their text ( what sets their mode apart )
    return {
        ask: 'option',
        choices: options.map(option => ({
            key: String(option.index),
            options: [option],
            label: engineOptionText(option),
        })),
    }
}

// The choice under way, if any : the card it is about ( when it is about one ) and what it
// asks next
export const engineStaging = computed((): EngineStagingView | null => {
    const options = stagedOptions()
    if (options.length == 0) {
        return null
    }
    const card = cardOf(options[0])
    const same = options.every(option => sameCard(cardOf(option), card))
    return { card: same ? card : undefined, step: stagingStep(options) }
})

// The Methuselahs the decision picks among, with the options naming each ( a referendum's term,
// the target of a card played ) : at the target step of a choice under way, else the Methuselahs a
// decision asks for
const seatPicks = computed((): Map<string, OptionView[]> => {
    const current = engineStaging.value
    const offered =
        current ?
            current.step.ask == 'target' ?
                current.step.choices.flatMap(choice => choice.options)
            :   []
        :   pendingOptions().filter(option => option.kind == 'choose_seat')
    const picks = new Map<string, OptionView[]>()
    for (const option of offered) {
        const target = engineRoles(option).target
        if (target instanceof Player) {
            picks.set(target.oid, [...(picks.get(target.oid) ?? []), option])
        }
    }
    return picks
})

// A click on this Methuselah's play area picks them
export function engineSeatPickable(player: Player): boolean {
    return seatPicks.value.has(player.oid)
}

// A click on a Methuselah's play area, outside its cards : true when it picked them, as their
// button does
export function engineSeatClick(player: Player): boolean {
    const options = seatPicks.value.get(player.oid)
    if (!options) {
        return false
    }
    engineNarrowStaging(options)
    return true
}

/**
 * The options SC's menu of actions offers for a minion, by entry ( see
 * EngineFloatingActionsCloud ) : the actions it can take, the cards it can play
 * from hand, the abilities it can use. Null when it can take no action.
 */
export function engineMinionMenuOptions(
    minion: Card,
): Record<EngineMinionMenuEntry, OptionView[]> | null {
    const options = pendingOptions()
    // The minion taking an action : the option's actor
    const actions = options.filter(
        o => o.kind == 'take_action' && sameCard(engineCard(o.actor), minion),
    )
    if (actions.length == 0) {
        return null
    }
    const named: ActionKind[] = ['bleed', 'hunt', 'diablerie', 'rescue', 'leave_torpor']
    const by = (kind: ActionKind) => actions.filter(o => o.action == kind)
    return {
        bleed: by('bleed'),
        hunt: by('hunt'),
        diablerize: by('diablerie'),
        rescue: by('rescue'),
        leaveTorpor: by('leave_torpor'),
        cardInHand: options.filter(o => o.kind == 'play' && sameCard(actorOf(o), minion)),
        // Its own card's too ( an ally's Ⓓ action : Freakish Conglomeration )
        cardInPlay: options.filter(
            o =>
                o.kind == 'use_ability' &&
                (sameCard(actorOf(o), minion) || sameCard(cardOf(o), minion)),
        ),
        other: actions.filter(o => !o.action || !named.includes(o.action)),
    }
}

// The cards the engine offers to play this card of the hand on ( a master put on a minion ) : empty
// when it is played on none, or can't be now
export function engineDropTargets(card: Card): Card[] {
    const targets: Card[] = []
    for (const option of pendingOptions()) {
        const { card: played, target } = engineRoles(option)
        if (option.kind == 'play' && isAlike(played, card) && target instanceof Card) {
            targets.push(target)
        }
    }
    return targets
}

/**
 * The cards being played that a card offered now cancels : the cards in limbo that a play names,
 * as its target or as what its cancel effect applies to. A cancel that names none is about the
 * card being played, the cards in limbo but its own.
 */
export const engineCancelable = computed((): Card[] => {
    const cards = useGameStateStore().cards
    const limbo = useEngineStore().limbo
    const found = new Map<string, Card>()
    for (const option of pendingOptions()) {
        if (option.kind != 'play') {
            continue
        }
        const cancels = (option.effects ?? []).filter(effect => effect.kind == 'cancel')
        const named = [
            engineRoles(option).target,
            ...cancels.map(effect => engineCard(effect.copy)),
        ]
        const inLimbo = named.filter(
            (card): card is Card => card instanceof Card && limbo.includes(card.oid),
        )
        const own = cardOf(option)?.oid
        const played =
            inLimbo.length > 0 || cancels.length == 0 ?
                inLimbo
            :   limbo.flatMap(oid => (oid == own ? [] : (cards[oid] ?? [])))
        for (const card of played) {
            found.set(card.oid, card)
        }
    }
    return [...found.values()]
})

// The options the table's highlights read : the pending ones, and during the influence phase the
// ones just answered ( see engineShownPending ), not to light the table off and on between two
// transfers when a card is offered in every window. A click never reads these
function glowOptions(): OptionView[] {
    return engineShownPending()?.options ?? []
}

// The highlight of each card of the table, by oid
const highlights = computed(() => {
    const map = new Map<string, EngineHighlight>()
    const current = engineStaging.value
    if (current) {
        for (const choice of current.step.choices) {
            for (const card of alike(choice.card)) {
                map.set(card.oid, 'candidate')
            }
        }
        // The card staged, unless it is a choice of the step ( a minion using its own card )
        for (const card of alike(current.card)) {
            if (!map.has(card.oid)) {
                map.set(card.oid, 'staged')
            }
        }
        markCancelable(map)
        return map
    }
    for (const option of glowOptions()) {
        for (const found of searchCards(option)) {
            map.set(found.oid, 'candidate')
        }
        const card = cardOf(option)
        if (!card) {
            continue
        }
        if (isUse(option) || isOwnAbility(option)) {
            for (const copy of alike(card)) {
                map.set(copy.oid, 'usable')
            }
        } else if (isPick(option)) {
            for (const copy of alike(card)) {
                map.set(copy.oid, 'candidate')
            }
        } else if (option.kind == 'take_action' && !map.has(card.oid)) {
            map.set(card.oid, 'actor')
        }
        const actor = actorOf(option)
        if (actor && !map.has(actor.oid)) {
            map.set(actor.oid, 'actor')
        }
    }
    markCancelable(map)
    return map
})

// The cards that can be cancelled stand out, whatever the choice under way
function markCancelable(map: Map<string, EngineHighlight>) {
    for (const card of engineCancelable.value) {
        if (!map.has(card.oid)) {
            map.set(card.oid, 'target')
        }
    }
}

export function engineHighlight(card: Card): EngineHighlight | null {
    return highlights.value.get(card.oid) ?? null
}

/**
 * A card the engine does not offer while it offers others on the table : it is dimmed, so that
 * what can be used stands out. The engine lists what it offers, never what it does not : with no
 * card offered ( a decision made of buttons, someone else's turn ) nothing is dimmed.
 */
export function engineDimmed(card: Card): boolean {
    return (
        useGameStateStore().isEngine &&
        highlights.value.size > 0 &&
        !highlights.value.has(card.oid) &&
        !engineCanInfluence(card)
    )
}

/**
 * The glow of a card in a game with the rules engine : its color, or null for
 * none ( always null in any other game ). An uncontrolled vampire blood can be moved on ( the
 * influence phase ) glows, as the crypt does : its Influence and Retro buttons are its own.
 */
export function engineCardGlowColor(card: Card): number | null {
    if (!useGameStateStore().isEngine) {
        return null
    }
    const highlight = highlights.value.get(card.oid)
    return (
        engineIsCardOffered(card) ? Colors.CARD_GLOW_OFFERED.color
        : highlight == 'candidate' ? Colors.CARD_GLOW_CANDIDATE.color
        : highlight == 'staged' ? Colors.CARD_GLOW_STAGED.color
        : highlight == 'target' ? Colors.CARD_GLOW_TARGET.color
        : null
    )
}

// A card the engine offers to use or to act ( the orange glow )
export function engineIsCardOffered(card: Card): boolean {
    const highlight = highlights.value.get(card.oid)
    return highlight == 'usable' || highlight == 'actor' || engineCanInfluence(card)
}

/**
 * A click on this card is the engine's ( engineCardClick ), not SC's selection :
 * any glowing card but a minion that can take an action ( it opens SC's menu
 * of actions, which needs it selected ) — even one whose card can be used, its
 * abilities in the menu ( an ally : Freakish Conglomeration ). A candidate or
 * the card staged is the choice under way's. A card that can be cancelled is only shown : no
 * choice starts from it.
 */
export function engineClaims(card: Card): boolean {
    const highlight = engineHighlight(card)
    return (
        !!highlight &&
        highlight != 'target' &&
        (highlight == 'candidate' || highlight == 'staged' || !engineMinionMenuOptions(card))
    )
}

// Where the click on this element was, to show the choice it starts from there
export function engineSourceOf(event: Event): EngineStagingSource | undefined {
    const element = event.currentTarget
    if (!(element instanceof Element)) {
        return undefined
    }
    const { left, top, width, height } = element.getBoundingClientRect()
    return { rect: { left, top, width, height } }
}

/**
 * Narrow the choice under way to these options : taken when a single one is left, unless it is
 * to be confirmed ( a card's lone use, started by a click on it ).
 *
 * The source is where the choice is shown from : it is kept as the choice is narrowed down.
 */
export function engineNarrowStaging(
    options: OptionView[],
    confirm = false,
    source?: EngineStagingSource,
) {
    const engine = useEngineStore()
    if (options.length == 1 && !confirm) {
        engine.staging = null
        engineChooseOption(options[0].index)
        return
    }
    if (source || !engine.staging) {
        engine.stagingSource = source ?? null
    }
    engine.staging = options.length > 0 ? options.map(option => option.index) : null
    if (!engine.staging) {
        engineSession()?.projection.cancelPreviews()
    }
}

// The choice under way is given up : a card dropped on the table for it goes back to the hand
export function engineCancelStaging() {
    const engine = useEngineStore()
    if (engine.staging) {
        engine.staging = null
        engineSession()?.projection.cancelPreviews()
    }
}

/**
 * A click on a card of the table : true when it was taken as ( part of ) a
 * choice. A candidate narrows the choice under way ; otherwise the options
 * about the card start one : the card played or picked, what a minion can
 * play or use. Anything else cancels the choice under way.
 */
export function engineCardClick(card: Card): boolean {
    if (!useEngineStore().pending) {
        return false
    }
    const current = engineStaging.value
    if (current) {
        const choice = current.step.choices.find(c => isAlike(c.card, card))
        if (choice) {
            engineNarrowStaging(choice.options)
            return true
        }
        if (isAlike(current.card, card)) {
            return true
        }
        // A card over a candidate took the click meant for it : ignored, the choice kept
        const candidates = current.step.choices.flatMap(c => alike(c.card))
        if (
            card.isIn.play &&
            overlappingCards(card).some(other => candidates.some(c => c.oid == other.oid))
        ) {
            return true
        }
        engineCancelStaging()
    }
    if (!engineClaims(card)) {
        return false
    }
    const options = pendingOptions()
    const about = options.filter(
        o => (isUse(o) || isPick(o) || isOwnAbility(o)) && isAlike(cardOf(o), card),
    )
    const played = options.filter(
        o => (o.kind == 'play' || o.kind == 'use_ability') && sameCard(actorOf(o), card),
    )
    const found = options.filter(o => searchCards(o).some(c => c.oid == card.oid))
    const picked =
        found.length > 0 ? found
        : about.length > 0 ? about
        : played
    if (picked.length == 0) {
        return false
    }
    // A card's lone use is confirmed, never taken on a click ( War Ghoul burning a location and
    // itself ) ; a pick or a card found stays one click ( a search's panel hides the central box )
    engineNarrowStaging(picked, found.length == 0 && !picked.some(isPick), { cardOid: card.oid })
    return true
}

// The values X can take, in order, when there is a choice ( the lowest first ) : a stepper
export function engineXOptions(options: OptionView[]): OptionView[] {
    const values = options.filter(option => option.kind == 'set_x')
    return values.length > 1 ? values.sort((a, b) => (a.amount ?? 0) - (b.amount ?? 0)) : []
}

// The steps of a combat ( and what follows a block ) : buttons, together under the combat
function isCombatOption(option: OptionView): boolean {
    return optionAnswer(option) == 'combat' || (option.kind == 'round_strike' && !option.card)
}

export function engineCombatOptions(options: OptionView[]): OptionView[] {
    return options.filter(isCombatOption)
}

/**
 * Is the combat's panel shown ? During the combat, or for a decision of one
 */
export const engineCombatShown = computed((): boolean => {
    const engine = useEngineStore()
    return (
        engine.inCombat ||
        !!engine.combat ||
        engineCombatOptions(engineShownPending()?.options ?? []).length > 0
    )
})

/**
 * An option a card of the table answers beside its click : a button on the card ( a blood burned
 * to pay ), the button of a card of the hand ( burn for a vote, To Bottom )
 */
function isOnCard(option: OptionView): boolean {
    return (onCardLabel(option) !== null || optionAnswer(option) == 'handCard') && !!cardOf(option)
}

/**
 * A master, action, event, power or conviction card played from the hand : what a turn is made of,
 * the player knows it, and the card glows in the hand. It needs no entry in the cards' list. A card that is also played in
 * an action or a combat ( a modifier, a reaction, a combat card ) keeps its entry : it is the answer
 * to what is going on.
 */
function isPlainTurnPlay(option: OptionView): boolean {
    const card = cardOf(option)
    if (option.kind != 'play' || !(card instanceof LibraryCard) || !card.isIn.hand) {
        return false
    }
    const { master, anyAction, event, power, conviction, actionModifier, reaction, combat } =
        card.isType
    return (
        (master || anyAction || event || power || conviction) &&
        !actionModifier &&
        !reaction &&
        !combat
    )
}

/**
 * The cards that can be interacted with now, one entry per card for the central box : a strike
 * from a weapon in play, a card from hand ( a strike, a maneuver, a prevention, a modifier, a
 * reaction, a master card, a burn for a vote ), an ability of a card in play, a button on a card
 * ( a blood burned to pay ), then the Edge when its pool can be gained. An entry starts the choice
 * about its card, as a click on it does ( its Disciplines, its target… ) : the card keeps glowing
 * on the table too. What is not a card's goes in the buttons ( engineLeftoverOptions ). The cards
 * of the turn played from the hand ( master, action, event... ) are not listed ( see
 * isPlainTurnPlay ) : they glow.
 *
 * In a combat, the combat's panel lists the cards, and the buttons on cards stay on them.
 */
export function engineCardChoices(options: OptionView[]): EngineStagingChoice[] {
    const inCombat = !!engineShownPending()?.combat
    // What the terms of a card played list beside its prompt is not listed twice
    const buttons = engineLeftoverOptions.value
    const about = options.filter(
        option =>
            (isUse(option) && !isPlainTurnPlay(option)) ||
            isOwnAbility(option) ||
            (option.kind == 'round_strike' && !!option.card) ||
            (!inCombat && isOnCard(option) && !buttons.includes(option)),
    )
    const choices = group(
        about,
        option => cardOf(option)?.oid ?? `option:${option.index}`,
        option => {
            const card = cardOf(option)
            return { card, label: card?.displayName ?? option.text ?? '' }
        },
    ).map(choice => ({
        ...choice,
        label:
            choice.options.length == 1 ? engineOptionText(choice.options[0])
            : choice.options[0].kind == 'play' ? t('engine.playCard', { card: choice.label })
            : choice.options[0].kind == 'follow_path' ?
                t('engine.followPath', { card: choice.label })
            :   t('engine.useCard', { card: choice.label }),
    }))
    // The Edge is a card of the table too ( its vote is the votes' panel's )
    const pool = inCombat ? [] : options.filter(option => option.kind == 'edge_pool')
    if (pool.length > 0) {
        choices.push({
            key: 'edge',
            options: pool,
            label: pool.length == 1 ? (pool[0].text ?? '') : t('theEdge.label'),
        })
    }
    return choices
}

/**
 * Whether an option is already answered on the table or in a dedicated central panel.
 */
function answeredOnTable(option: OptionView): boolean {
    const pending = engineShownPending()
    const gameState = useGameStateStore()
    const options = pending?.options ?? []
    switch (optionAnswer(option)) {
        case 'actor':
            return !!engineCard(option.actor)
        case 'minion':
            return !!engineCard(option.minion)
        case 'pass':
            return !!gameState.action || !!gameState.referendum
        case 'allocation':
            return !!pending?.allocation
        case 'xStepper':
            return engineXOptions(options).length > 0
        // The Edge glows : a click gains its pool or casts its vote ( see engineEdgeOptions ) ; the
        // votes panel holds the Edge's, the political action card's and the votes it grants too
        case 'edge':
        case 'methuselahVote':
            return true
        // The influence phase's transfers : SC's own moves on the table
        case 'tableMove':
            return true
        // The hand card's own button glows ( burn, To Bottom : see CardInHandGO )
        case 'handCard':
            return !!cardOf(option)
    }
    if (isUse(option) || isPick(option) || isOwnAbility(option)) {
        return !!cardOf(option)
    }
    // A search : in its zone ( it glows ), else a button of the central box
    if (isSearch(option)) {
        return searchCards(option).length > 0
    }
    // A vampire's own ability : in its menu, when it can act
    if (option.kind == 'use_ability') {
        const actor = actorOf(option)
        return !!actor && engineMinionMenuOptions(actor) !== null
    }
    if (onCardLabel(option) !== null) {
        return !!cardOf(option) || !!engineCard(option.minion)
    }
    return isCombatOption(option)
}

/**
 * The terms of the referendum are being chosen, by the user : the choice is alone in the central
 * box, the referendum's panel comes when the votes do. The terms chosen are told apart, from the
 * minion who calls it ( EngineReferendumTerms ).
 */
export const engineChoosingTerms = computed(
    (): boolean =>
        useEngineStore().referendumStep == 'terms' &&
        !!useEngineStore().pending &&
        !!useGameStateStore().referendum,
)

/**
 * Where the choices of the decision are shown : in the panel of the referendum, the combat or the
 * action when there is one ( it is that panel which tells what the decision is about ), else in
 * the central box on their own.
 */
export type EngineChoicesPlace = 'referendum' | 'combat' | 'action' | 'box'

export const engineChoicesPlace = computed((): EngineChoicesPlace => {
    const gameState = useGameStateStore()
    if (gameState.referendum) {
        return engineChoosingTerms.value ? 'box' : 'referendum'
    }
    if (engineCombatShown.value) {
        return 'combat'
    }
    return gameState.action ? 'action' : 'box'
})

// The Edge, usable now : its pool in the unlock phase, its vote in a polling — it glows, a click
// on it takes the option ( see gestures.ts changeTheEdgeControl )
export const engineEdgeOptions = computed((): OptionView[] =>
    (engineShownPending()?.options ?? []).filter(
        option => option.kind == 'edge_pool' || option.kind == 'cast_edge',
    ),
)

// The votes of a polling that are no vampire's : the Edge's, the political action card's, those
// it grants a Methuselah ( Trumped-Up Charges ) : buttons beside "All my votes"
export const engineMethuselahVoteOptions = computed((): OptionView[] =>
    (engineShownPending()?.options ?? []).filter(
        option => optionAnswer(option) == 'methuselahVote',
    ),
)

/**
 * The options nothing else answers ( see answeredOnTable ), for the central box with the
 * decision's prompt : a library search, an exchange, a cost, a draw alternative ( Shilmulo Tarot ),
 * the political action card's vote, the Edge's pool, a contest… The influence and discard
 * phases' own moves stay on the table, a phase's end on the turn controls. The options of a card
 * of the table are its entry in the cards' list ( see engineCardChoices ), not a button.
 */
export const engineLeftoverOptions = computed((): OptionView[] => {
    const pending = engineShownPending()
    if (!pending) {
        return []
    }
    // A pass that does something is one answer of a yes / no : the other ( a card's button,
    // Priority Contract's "Burn: gain 3 pool" on a minion across the table ) beside it
    const effectPass = pending.options.some(isEffectPass)
    // The terms of a card played are its question : beside its prompt, even those a button on a
    // card answers ( Vessel's "burn a Blood Doll", on a vampire across the table )
    const terms = pending.window == 'play_terms'
    return pending.options.filter(option =>
        option.kind == 'pass' ?
            isEffectPass(option)
        :   optionAnswer(option) != 'tableMove' &&
            !(option.kind == 'discard' && pending.window == 'discard_phase') &&
            !(option.kind == 'draw_crypt' && pending.window == 'influence_transfers') &&
            (!answeredOnTable(option) || ((effectPass || terms) && onCardLabel(option) !== null)),
    )
})

/**
 * A pass that does something ( Anarch Convert's "Gain 1 pool", Rotting Behemoth's burn ) : a
 * choice like the others, in the central box beside them — the fixed button says only "Pass" or
 * "Decline". A pass that ends a phase, declines or lets a block stand, or takes none of the options
 * ( no effects : a search stopped ) stays there alone.
 */
function isEffectPass(option: OptionView): boolean {
    return (
        option.kind == 'pass' &&
        (option.effects ?? []).some(effect => effect.kind != 'end_phase' && effect.kind != 'block')
    )
}

// The phases the turn is played in : its moves are the cards that glow, a pass ends the phase
const TURN_PHASE_WINDOWS: EngineWindow[] = ['master_phase', 'minion_phase']

/**
 * The pass that only passes ( no effect of its own ) : what a panel of choices offers at their end
 * ( "or Pass" ), where the player is looking. Not the pass that ends a phase : its moves are the
 * glowing cards, an "or Pass" beside the few choices listed would mislead.
 */
export const enginePlainPass = computed((): OptionView | undefined => {
    const pending = engineShownPending()
    const pass = pending?.options.find(option => option.kind == 'pass')
    return (
            pass &&
                !isEffectPass(pass) &&
                !(pass.effects ?? []).some(effect => effect.kind == 'end_phase') &&
                !TURN_PHASE_WINDOWS.includes(pending?.window ?? 'unknown')
        ) ?
            pass
        :   undefined
})

// The combat's panel lists moves ( its steps, the cards that can be played ) : it holds the "or
// Pass" at the end of their row
export const engineCombatMoves = computed((): boolean => {
    const options = engineShownPending()?.options ?? []
    return (
        engineChoicesPlace.value == 'combat' &&
        (engineCombatOptions(options).length > 0 || engineCardChoices(options).length > 0)
    )
})

// The pass declines to block : the seat's last decline, or its minion's attempt short of the stealth
export function engineDeclinesBlock(option: OptionView): boolean {
    return (
        option.kind == 'pass' &&
        (option.effects ?? []).some(effect => effect.kind == 'block' && effect.detail == 'declines')
    )
}
