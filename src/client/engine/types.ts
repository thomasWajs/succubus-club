import type {
    Allocation,
    Decision,
    EndReason,
    Event,
    OptionKind,
    OptionView,
    SlotRef,
    TableView,
    Target,
    VoteTotals,
    Window,
    Zone,
} from '@/client/engine/api.ts'
import type { Card } from '@/shared/model/Card.ts'
import type { Player } from '@/shared/model/Player.ts'
import type { AnyGameMutation } from '@/shared/state/gameMutations.ts'
import type { KrcgId } from '@/shared/types/gateway.ts'
import type { DisciplineUse } from '@/shared/types/state.ts'

// The decision the user is asked, as the engine store holds it
export type EngineDecision = {
    decision: number
    seat: number
    window: Window
    options: OptionView[]
    // The paths a Sabbat vampire may follow, set aside while the user declined them for this game
    // ( see engineDeclinePaths ) : they are not among the options
    paths: OptionView[]
    prompt?: string | null
    undo: boolean
    allocation?: Allocation | null
    votes?: VoteTotals | null
    combat: EngineCombat | null
    decline: boolean
}

export type EngineCombat = {
    minions: [string, string]
    involved: boolean
    round: number
    // Null while it is not determined
    range: string | null
    sides: EngineCombatSideView[]
}

export type EngineCombatSideView = {
    name: string
    // The minion's card, for its close-up
    card?: Card
    own: boolean
    strike?: string
    second?: string
    secondCard?: Card
    secondStrike?: string
    maneuvers: number
    presses: number
}

// A counted marker : a round chip on the minion ( a location's vandal counters ), one color a kind
export type EngineChip = { kind: EngineChipKind; n: number; name: string }
export type EngineChipKind = 'hostage' | 'nightmare' | 'torture' | 'effect' | 'vandal'

// A piece of a text : a card name ( it has the card's identity ), a Discipline marker ( [obf] inferior,
// [OBF] superior : `use` is the icon to show ), or plain text
export type EngineTextSegment = {
    text: string
    krcgId?: KrcgId
    isCrypt?: boolean
    use?: DisciplineUse
}

// How the table numbers a card : the engine's copy number, or the key of the place of a card the
// view leaves unnumbered ( a back ), which stays as long as the card stays there
export type Copy = number | string

// Where a card in play was, kept in the tab's storage for a page refresh : its copy, its region's
// name and its coordinates
export type EnginePosition = [copy: Copy, region: string, x: number, y: number]

// What the user arranged, which the engine does not know : the cards in play, and the order of the
// hand ( its copies )
export type EngineLayout = { positions: EnginePosition[]; hand: Copy[] }

// What the table finds by the engine's numbers : a card by its copy, a Methuselah by its seat
export type TableLookup = {
    card(copy: Copy | null | undefined): Card | undefined
    player(seat: number): Player
    target(target: Target | null | undefined): Card | Player | undefined
    // An uncontrolled vampire by its place, as the last view had it
    uncontrolled(slot: SlotRef): Card | undefined
    // The card a `card_moves` is about, brought to where the view puts it : found, or made if the
    // table does not have it yet. Nothing for what the view does not show ( a hidden pile )
    moved(event: Extract<Event, { kind: 'card_moves' }>): void
}

// What an option names on the table, by role
export type EngineRoles = {
    card?: Card // the card played, used, moved ; the uncontrolled vampire influenced
    minion?: Card // the minion it is about ( a minion's action : its menu )
    actor?: Card // the minion playing the card, using the ability
    target?: Card | Player
}

// How a card of the table is highlighted : a card that can be played, a minion that can act
// ( or play something ), a candidate of the choice under way ( or of a pick ), the card that
// choice is about, a card being played that a card of the hand can cancel
export type EngineHighlight = 'usable' | 'actor' | 'candidate' | 'staged' | 'target'

// One way to narrow the choice under way : its options, and the card that stands for it
export type EngineStagingChoice = { key: string; options: OptionView[]; card?: Card; label: string }

// What the choice under way asks next
export type EngineStagingStep = {
    ask: 'card' | 'ability' | 'actor' | 'mode' | 'target' | 'option'
    choices: EngineStagingChoice[]
}

// The choice under way, staged : the card all its options share ( none when they differ ), and
// what it asks next
export type EngineStagingView = { card: Card | undefined; step: EngineStagingStep }

// A place of the screen, in pixels of the window
export type EngineScreenRect = { left: number; top: number; width: number; height: number }

// What started the choice under way, where it is shown from : a card of the table, or the button
// that was clicked ( where it was on the screen )
export type EngineStagingSource = { cardOid: string } | { rect: EngineScreenRect }

// The entries of SC's menu of actions for a minion, by identifier ( the label shown is translated )
export type EngineMinionMenuEntry =
    | 'bleed'
    | 'hunt'
    | 'diablerize'
    | 'rescue'
    | 'leaveTorpor'
    | 'cardInHand'
    | 'cardInPlay'
    | 'other'

export type EngineDecidedOut = {
    type: 'decided'
    decision: number
    seat: number
    window: Window
    // The option taken ( a pass, when it passed by itself )
    choice: OptionView
    events: Event[]
    // The table right after this decision and what it did : the events told with it
    view: TableView
    replayed?: boolean
}

// The engine's run before a decision ( the end of what the previous one started, the phases ),
// with the table as that decision finds it
export type EngineRanOut = {
    type: 'ran'
    events: Event[]
    view: TableView
    replayed?: boolean
}

// The end of the game
export type EngineOverOut = {
    type: 'over'
    reason: EndReason
    vps: number[]
    events: Event[]
    view: TableView
    replayed?: boolean
}

/**
 * One step of the game for the driver : a decision of the user's, a decision taken ( by anyone, the
 * table after it ), the engine's run before a decision, or the end ; with the events told with it.
 * A step `replayed` was played before a page refresh, and is told again to rebuild the table and
 * its log : a decision of the user's is never replayed, it comes as the run before it, its answer
 * as the decision taken next.
 */
export type EngineOut =
    | ({ type: 'decision'; events: Event[] } & Decision)
    | EngineDecidedOut
    | EngineRanOut
    | EngineOverOut

// The cards looked at, shown until closed
export type EngineLooked = {
    seat: number
    // The name of the player whose zone it is
    name: string
    zone: Zone | null
    own: boolean
    cards: number[]
}

// An option answered by a button on the card it is about
export type EngineCardOption = { card: Card; option: OptionView; label: string }

// What the user answers to the decision asked : an option ( and the card named, if it asks for
// one ), an undo, an allocation of amounts, or all the votes for or against
export type EngineAnswer =
    | { index: number; card?: number }
    | { undo: true }
    | { amounts: number[] }
    | { favor: boolean }
    // The engine's settings changed : the decision is asked again under them
    | { settings: true }

// A move of the user repeated on the next decisions ( blood moved by several at once )
export type EngineRepeat = { kind: OptionKind; card: string | undefined; left: number }

// A move of the user waiting for the window it can be made in ( after the auto pass )
export type EngineDeferred = { gameMutation: AnyGameMutation; window: Window }
