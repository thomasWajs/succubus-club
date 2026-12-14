/* zvtes protocol 3.14.0 (docs/protocol.md): generated from
 * crates/api/schema.json by scripts/gen_ts.py, do not edit. */
export const PROTOCOL_VERSION = '3.14.0'

/**
 * Take the seat (the first frame on a connection: the seat's token,
 * on a server), or take it again after a disconnection: `after` the
 * last message's `seq` received, the host resends what followed;
 * otherwise `joined`, then the pending decision if it is the seat's.
 */
type InJoin = {
    after?: number | null
    token?: string | null
    type: 'join'
}

/**
 * Take an option of the pending decision, by its `index`; a
 * `name_card` option with the library card named.
 */
type InAnswer = {
    card?: number | null
    decision: number
    option: number
    type: 'answer'
}

/**
 * Answer an allocation under way whole: one amount per recipient, in
 * the decision's `allocation.recipients` order.
 */
type InAllocate = {
    amounts: number[]
    decision: number
    type: 'allocate'
}

/**
 * Cast all the votes the decision's `votes` counts one way; a
 * standing order for the rest of the polling (each vampire's turn
 * to cast is answered by it).
 */
type InVoteAll = {
    decision: number
    favor: boolean
    type: 'vote_all'
}

/**
 * Take back the seat's last decision, from the pending `decision`
 * (whose `undo` says it can), with whatever the bots decided or was
 * revealed since (docs/protocol.md, `undo`). Named so a command sent
 * twice undoes once.
 */
type InUndo = {
    decision: number
    type: 'undo'
}

/**
 * Change some of the seat's settings; the pending decision is sent
 * again under them.
 */
type InSettings = {
    type: 'settings'
} & SettingsPatch

/** Leave the game: it ends, recorded as abandoned by the seat. */
type InLeave = {
    type: 'leave'
}

/**
 * A problem or a remark from the player (1 to 4,000 characters,
 * trimmed), kept in the game's record at the pending decision (else
 * the last one), even once over; answered `noted`.
 */
type InFeedback = {
    text: string
    type: 'feedback'
}

/**
 * A command as sent: an optional client id, echoed by an `error` it
 * causes.
 */
export type In = {
    id?: number | null
} & (InJoin | InAnswer | InAllocate | InVoteAll | InUndo | InSettings | InLeave | InFeedback)

type OutJoined = {
    type: 'joined'
} & Joined

/**
 * What one step of the game did, in order: a decision taken (its
 * first event: `decided`, `auto_passed` or `undone`) and what
 * followed until the next decision; or, once, the deal. With the
 * table after it when the seat's settings ask views on every step.
 */
type OutEvents = {
    events: Event[]
    type: 'events'
    view?: TableView | null
}

/**
 * The seat must decide; sent again on `join` and after a settings
 * change while pending.
 */
type OutDecision = {
    type: 'decision'
} & Decision

type OutOver = {
    type: 'over'
} & Over

/** A command refused; the game is unchanged. */
type OutError = {
    type: 'error'
} & Error

/** The seat's `feedback`, recorded at this decision. */
type OutNoted = {
    decision: number
    type: 'noted'
}

/** An interactive seat connected or disconnected (docs/protocol.md §5). */
type OutPresence = {
    connected: boolean
    seat: number
    type: 'presence'
}

/**
 * Sent first (unnumbered) when a seat joins `after` 0 and the host holds
 * every message: those up to `through` are the game so far, told again;
 * the ones after it are live (docs/protocol.md §2).
 */
type OutReplay = {
    through: number
    type: 'replay'
}

/**
 * A message as sent: numbered per seat from 1, so a client rejoining
 * `after` the last it received gets the rest.
 */
export type Out = {
    /** The client id of the command it answers (an `error`). */
    reply_to?: number | null
    seq: number
} & (OutJoined | OutEvents | OutDecision | OutOver | OutError | OutNoted | OutPresence | OutReplay)

export type GameSpec = {
    /**
     * Pool for auto-dealt bot seats (`mix` or `meta`; default `mix`).
     * Ignored at 2 seats (VEKN two-player lists).
     */
    bot_pool?: BotPool | null
    /** The client's self-description ("succubus-club 1.4"), recorded. */
    client?: string | null
    /** In seating order: 2 to 5. */
    seats: SeatSpec[]
    /**
     * The deal's 128-bit hex seed (32 lowercase hex digits); the host picks
     * one from OS CSPRNG when absent (and records it). The server always draws
     * its own unless the request carries the admin token (a fixed deal for a
     * playtest). Historical 1.x/2.x integer seeds also deserialize for replay.
     */
    seed?: string | null
    /**
     * Optional broadcast delay in seconds for spectator connections (absent or
     * 0: live public spectators with zero delay).
     */
    spectator_delay?: number | null
    /** In player turns; the engine's default when absent. */
    time_limit?: number | null
}

/**
 * Response to `POST /games`: game id, per-seat one-time claim codes, public
 * spectator token, and any bot decks dealt by the server.
 */
export type CreatedGame = {
    /** Each seat's deck the server dealt, by its catalog name (`null`: sent). */
    dealt: (string | null)[]
    game: string
    seats: SeatClaim[]
    spectator_token: string
}

/** Request body for `POST /games/{game}/claim`. */
export type ClaimRequest = {
    claim: string
}

/** Response to `POST /games/{game}/claim`: private seat token for `join`. */
export type ClaimResponse = {
    game: string
    seat: number
    token: string
}

type SpecErrorSeats = {
    error: 'seats'
    n: number
}

/**
 * Cards outside the engine's pool, as the decklist names them (a
 * KRCG id, a name, or a vampire's name several carry without its
 * suffix).
 */
type SpecErrorUnsupported = {
    cards: string[]
    error: 'unsupported'
    seat: number
}

/**
 * A deck too small to deal (a crypt under 4 cards, a library under
 * 7), or a card counted past 255.
 */
type SpecErrorDeckSize = {
    crypt: number
    error: 'deck_size'
    library: number
    seat: number
}

/**
 * A two-player game's deck outside VEKN's variant (§1): its cards
 * off the variant's list of allowed cards (KRCG ids), or a library
 * outside 40 to 60 cards.
 */
type SpecErrorTwoPlayerDeck = {
    cards: string[]
    error: 'two_player_deck'
    library: number
    seat: number
}

/**
 * Never sent: a card outside the pool, a card id that is no card
 * among them, is `unsupported`.
 */
type SpecErrorUnknownCard = {
    error: 'unknown_card'
    id: string
    seat: number
}

/** A bot profile the host does not offer. */
type SpecErrorProfile = {
    error: 'profile'
    profile: string
    seat: number
}

/**
 * No human or external agent seat in the spec (the server hosts no
 * bot-only games).
 */
type SpecErrorHumans = {
    error: 'humans'
    n: number
}

/** A time limit over the host's. */
type SpecErrorTimeLimit = {
    error: 'time_limit'
    max: number
}

/** Not a valid 128-bit hex seed (1 to 32 hex digits). */
type SpecErrorSeed = {
    error: 'seed'
}

/** Why a game spec is refused (`POST /games`). */
export type SpecError =
    | SpecErrorSeats
    | SpecErrorUnsupported
    | SpecErrorDeckSize
    | SpecErrorTwoPlayerDeck
    | SpecErrorUnknownCard
    | SpecErrorProfile
    | SpecErrorHumans
    | SpecErrorTimeLimit
    | SpecErrorSeed

export type GameRecord = {
    /** Per bot seat, the profile resolved. */
    bots?: BotRecord[]
    ended?: number | null
    /** The engine's commit. */
    engine: string
    entries: Entry[]
    protocol: string
    result?: GameResult | null
    /**
     * The spec as played: the seed always set, human seats' names
     * replaced by "human".
     */
    spec: GameSpec
    /** Unix milliseconds. */
    started: number
}

/**
 * What a choice is about (`Decision::about`): each field given where
 * the purpose (or the terms) has it (docs/protocol.md §5).
 */
export type About = {
    /** A capacity it depends on (the young vampires Neonate Breach spares). */
    cap?: number | null
    /** A card it names: in play (`copy`) or by name (`id`). */
    card?: CardRef | null
    /** A clan, a circle (snake_case ids). */
    clan?: string | null
    /**
     * What sets it apart within its purpose, a snake_case id
     * (`minion_of`: `lock`, `lock_vampires`, `corrupt`…).
     */
    detail?: string | null
    /**
     * A second amount (the most a Methuselah burns, the damage blood
     * avoids).
     */
    m?: number | null
    /**
     * The minion it concerns: the one blood moves from, a block
     * attempt's, the one entering play.
     */
    minion?: number | null
    /** How many: still to pay, at most, to discard, damage, blood… */
    n?: number | null
    /**
     * The Methuselah it concerns: whose minions, ash heap, hand,
     * uncontrolled region.
     */
    seat?: number | null
    /** A second minion: the one blood moves to. */
    to?: number | null
}

export type ActionKind =
    | 'bleed'
    | 'hunt'
    | 'leave_torpor'
    | 'rescue'
    | 'diablerie'
    | 'employ'
    | 'recruit'
    | 'political'
    | 'burn_card'
    | 'steal_card'
    | 'equip'
    | 'equip_from'
    | 'equip_found'
    | 'become_anarch'
    | 'card'
    | 'ability'
    | 'red_list_hunt'
    | 'power'
    | 'burn_imbued'
    | 'unknown'

export type ActionOutcome =
    | 'succeeds'
    | 'blocked'
    | 'fails'
    | 'fizzles'
    | 'ousted'
    | 'ends'
    | 'unknown'

/** What an action is: its kind, its card, what grants it. */
export type ActionRef = {
    /** The action card, for a card action. */
    card?: Card | null
    kind: ActionKind
    /** What grants the action: a card in play, or another vampire. */
    source?: Card | null
    /**
     * What it is aimed at, as it stands when told: a Methuselah (a
     * bleed's: the one bled), or the minion or card in play it targets
     * (an uncontrolled vampire not named).
     */
    target?: Target | null
}

/** Where an action stands. */
export type ActionStep =
    | 'announced'
    | 'would_succeed'
    | 'blocked'
    | 'after_combat'
    | 'resolved'
    | 'open'
    | 'attempt'
    | 'declined'
    | 'diablerie'
    | 'unknown'

export type ActionView = {
    acting: number
    bleed?: number | null
    /** The Methuselah bled, for a bleed. */
    bleed_target?: number | null
    /** The minion attempting the block, or that blocked, and its intercept. */
    blocker?: number | null
    /** The action card, for a card action. */
    card?: Card | null
    /** The Methuselahs who declined to block. */
    declined?: number[]
    /**
     * The attempt under way is short of the stealth and its Methuselah
     * passed: blocks are not declined yet, and it declines unless the
     * table helps the attempt before the round ends.
     */
    declining?: boolean
    intercept?: number | null
    /**
     * The second vampire of a joint block attempt (Coterie Tactics), or of
     * a joint block the one not picked as the blocker.
     */
    joint_blocker?: number | null
    kind: ActionKind
    /** Its mode (Disciplines, level) and X. */
    mode?: Mode | null
    seat: number
    /** The card in play granting the action (a location's, an equipment's). */
    source?: number | null
    stealth: number
    step: ActionStep
    target?: Target | null
    x?: number | null
}

/** Points allocated to a Methuselah or a card in play. */
export type Allocated = {
    /**
     * What each allocated point does to `to` (e.g. `pool` `n` −1 burns
     * pool, `pool` `n` +1 gains pool, `burn` burns the card).
     */
    effects?: Effect[]
    points: number
    to: Target
}

/**
 * An allocation of points under way, answered whole with
 * `Command::Allocate`: all `points` given, at most `cap` to a recipient,
 * at least `min_nonzero` recipients given some.
 */
export type Allocation = {
    min_nonzero: number
    points: number
    /** In the order `amounts` lists them. */
    recipients: Recipient[]
}

/** Why an allocation is refused. */
export type AllocationError = 'none' | 'length' | 'total' | 'cap' | 'min_nonzero' | 'unknown'

/**
 * Pool the server draws from when dealing bot seats sent with no deck
 * (`docs/protocol.md` §10 `POST /games`).
 */
export type BotPool = 'mix' | 'meta'

export type BotRecord = {
    /** "network" or a scripted style. */
    kind: string
    /**
     * A network's nudges by name, those not zero (records before 1.7.0
     * have none).
     */
    nudges?: Record<string, number>
    profile: string
    seat: number
    /**
     * Its sampling seed (at most 2^53 − 1, `SEED_MAX`):
     * replaying uses the recorded options, the seed re-simulates the bot.
     */
    seed: number
    temperature?: number | null
    /** The weights' SHA-256, for a network. */
    weights?: string | null
}

/** Who answered a decision. */
export type By = 'human' | 'bot' | 'order' | 'auto' | 'external_agent' | 'unknown'

/**
 * A physical card: its copy where the viewer may follow it, its KRCG id
 * where the viewer sees its face. A card in another seat's hand, a
 * library or a crypt has neither (a card back).
 */
export type Card = {
    copy?: number | null
    /** A crypt card (else a library card), hidden or not. */
    crypt?: boolean
    id?: number | null
    /**
     * Its label among the copies of the same card from the same deck the
     * viewer sees (1, 2…: "Embrace #2"): the lowest number no other
     * visible copy holds, given as it comes into sight. With `id` only.
     */
    nth?: number | null
    /**
     * A minion's number among the minions of its name the viewer has
     * met this game, from the second on ("War Ghoul (2)", whatever its
     * deck), kept once given (an undo takes back those given since); none
     * for the first, nor a ghoul token. On a minion in the view and on
     * its entering or leaving play.
     */
    numbered?: number | null
}

/**
 * A card an option names: its KRCG id when the viewer may know it, its
 * copy when it is one physical card (on the table; not a card in hand,
 * where copies alike are one option).
 */
export type CardRef = {
    copy?: number | null
    /**
     * Played from cards stored on this card in play (or minion: Hukros),
     * not from the hand.
     */
    from?: number | null
    id?: number | null
}

/** A deck the engine ships, as `GET /catalog` names it, with what it is. */
export type CatalogDeck = {
    /** The event's day, `YYYY-MM-DD`. */
    date?: string | null
    /** The event it won. */
    event?: string | null
    kind: DeckKind
    /** The decklist, as `GET /catalog` gives it. */
    list: Record<string, number>
    /** Its name in `GET /catalog`. */
    name: string
    /**
     * The deck's own name: `name` without its ` (set)` (a precon's,
     * a starter's) or ` (event, date)` (a tournament winner's).
     */
    title: string
    /** A tournament winner's TWDA id. */
    twda?: string | null
}

/**
 * What made a `pool`, `blood` or `counters` change: a cost paid or an effect, of a
 * card or of the rules.
 */
export type Cause = {
    /** A card played or in play, or a minion (its action, its ability). */
    card?: Card | null
    kind: CauseKind
    /** A rule of the game, with no card. */
    rule?: CauseRule | null
}

export type CauseKind = 'cost' | 'effect' | 'unknown'

export type CauseRule =
    | 'diablerie'
    | 'strikes'
    | 'transfer'
    | 'oust'
    | 'edge'
    | 'contest'
    | 'disease'
    | 'capacity'
    | 'vote'
    | 'withdrawal'
    | 'unknown'

/**
 * What identifies an option: two options of one decision never share a
 * key (copies alike in hand are one option). A record keeps each answer
 * by its key, with the engine's copy numbers: a later engine finds the
 * same option whatever its index or however it describes it.
 */
export type ChoiceKey = {
    /** Which of a card's abilities, when it has several. */
    ability?: number | null
    /** The action a minion takes (`take_action`). */
    action?: ActionKind | null
    /** The minion playing the card, using the ability, taking the action. */
    actor?: number | null
    /** An amount: blood, pool, votes, X, points. */
    amount?: number | null
    /** The blood an ability moves onto (+) or off (−) the vampire it is on. */
    blood?: number | null
    /** The card played, used, taken, discarded or named. */
    card?: CardRef | null
    /** For or against a referendum. */
    favor?: boolean | null
    kind: OptionKind
    /**
     * The minion the option is about otherwise (blocker, voter, payer,
     * the vampire an ability is on).
     */
    minion?: number | null
    /** The mode a card is played in (`play`). */
    mode?: Mode | null
    /**
     * An uncontrolled vampire the option names, by its place (its card
     * face down to the others: `target` names its copy only to who
     * sees it).
     */
    slot?: SlotRef | null
    target?: Target | null
    /** A clan, a Discipline, a circle chosen: its snake_case id. */
    value?: string | null
    /** Where a card chosen by name comes from (a search). */
    zone?: ZoneRef | null
}

export type CombatSide = {
    maneuvers: number
    minion: number
    presses: number
    /**
     * A minion out of the combat striking beside this one (Winged
     * Second).
     */
    second?: number | null
    /** The second's strike this round, once declared. */
    second_strike?: Strike | null
    /**
     * Its strike once declared (the blocker chooses knowing the acting
     * minion's), kept shown once resolved until the next pair.
     */
    strike?: Strike | null
}

export type CombatView = {
    /** The acting minion first. */
    minions: number[]
    range?: Range | null
    round: number
    /** Each side, the acting minion's first. */
    sides: CombatSide[]
}

export type Decision = {
    /**
     * The particulars of the choice a prompt names, beyond its purpose,
     * source and options: how many, whose, which minion or card.
     */
    about?: About | null
    allocation?: Allocation | null
    decision: number
    /**
     * Why a minion phase offers no `pass`: what it must do before it ends
     * (other minions' actions may wait too). Empty otherwise.
     */
    due?: Due[]
    /**
     * The options shown (the seat's settings may hide some: indices keep
     * the engine's numbering).
     */
    options: OptionView[]
    /**
     * What is chosen, in English ("Camarilla's Iron Fist: choose the
     * Methuselah who gains 1 pool"), when the seat's settings ask for text.
     */
    prompt?: string | null
    /** What an effect asks the choice for, when one does. */
    purpose?: Purpose | null
    seat: number
    /**
     * The card (or minion, by its card) whose terms or effect this
     * decision chooses, when it is one: the options' `effects` say what
     * each choice gets.
     */
    source?: CardRef | null
    /** `Command::Undo` would take back the seat's previous decision. */
    undo: boolean
    view: TableView
    votes?: VoteTotals | null
    window: Window
}

/** Where a catalog deck comes from. */
export type DeckKind = 'precon' | 'starter' | 'twda'

export type DisciplineLevel = {
    /** The KRCG abbreviation, lowercase: `dom`, `aus`… */
    discipline: string
    superior: boolean
}

/**
 * What a minion phase waits for (`Decision::due`): the minion that must
 * hunt or take its mandatory action, the card taking control of its host.
 */
export type Due = {
    copy: number
    kind: DueKind
}

/** What a minion phase waits for before it may end (`Decision::due`). */
export type DueKind = 'hunt' | 'action' | 'take_control' | 'bleed' | 'unknown'

/**
 * One thing an option does, to whom (docs/protocol.md §7): a curated
 * vocabulary — a kind, an amount, whom it applies to — not the engine's
 * own effects.
 */
export type Effect = {
    /** An action declared (`action`). */
    action?: ActionKind | null
    /** A card named (to hand, discarded, fetched, put on the target). */
    card?: number | null
    /**
     * Of this clan (a snake_case clan id: the chosen Toreador; on an
     * `on: target` effect, the clan its target must be).
     */
    clan?: string | null
    /** The minion or card in play it applies to, when known. */
    copy?: number | null
    /** A cost paid to take the option, not what it does. */
    cost?: boolean
    /**
     * What sets it apart within its kind, a snake_case id: `this_round`,
     * `guns`, `per_counter`, `then_bottom`… (docs/protocol.md §7).
     */
    detail?: string | null
    /** Votes for (true) or against. */
    favor?: boolean | null
    kind: EffectKind
    /** Signed: gained (+) or lost, spent (−); with `x`, per X. */
    n?: number | null
    /**
     * Whom it applies to, as the option sees it: its target, the card's
     * minion, the acting minion…; the seat's own when absent.
     */
    on?: On | null
    range?: Range | null
    /** What a chosen minion or Methuselah becomes (`role`). */
    role?: Role | null
    /** The Methuselah it applies to (a pool, a hand), when known. */
    seat?: number | null
    /** A strike (`strike`). */
    strike?: Strike | null
    to?: Zone | null
    /** Only if this comes to pass. */
    when?: When | null
    /** The amount is the X chosen (times `n` when given). */
    x?: boolean
}

export type EffectKind =
    | 'pool'
    | 'blood'
    | 'counters'
    | 'transfers'
    | 'damage'
    | 'strike'
    | 'strength'
    | 'stealth'
    | 'intercept'
    | 'bleed'
    | 'prevent'
    | 'press'
    | 'maneuver'
    | 'range'
    | 'end_combat'
    | 'enter_combat'
    | 'burn'
    | 'lock'
    | 'unlock'
    | 'steal'
    | 'draw'
    | 'discard'
    | 'search'
    | 'votes'
    | 'referendum'
    | 'cancel'
    | 'hand_size'
    | 'corruption'
    | 'life'
    | 'immune'
    | 'move'
    | 'fails'
    | 'action'
    | 'hunt'
    | 'cost'
    | 'keep'
    | 'role'
    | 'end_phase'
    | 'block'
    | 'unknown'

/** One Methuselah left (or none). */
type EndReasonLastStanding = {
    type: 'last_standing'
}

type EndReasonTimeLimit = {
    type: 'time_limit'
}

/**
 * The last human seat was ousted: the bots do not play on (victory
 * points as they stand).
 */
type EndReasonHumansOusted = {
    type: 'humans_ousted'
}

/** A seat left (`Command::Leave`). */
type EndReasonAbandoned = {
    seat: number
    type: 'abandoned'
}

/**
 * The game went idle too long: evicted from memory, resumable on
 * reconnect with a seat token (docs/protocol.md §2).
 */
type EndReasonIdleTimeout = {
    type: 'idle_timeout'
}

/**
 * The engine failed (or ran out of steps); the game is recorded with
 * the failure.
 */
type EndReasonEngineError = {
    type: 'engine_error'
}

/**
 * The server restarted with the game going: recorded only (no client
 * is told), victory points as its record reads on the restarted
 * server's engine.
 */
type EndReasonServerRestart = {
    type: 'server_restart'
}

/**
 * A reason a later host gives that this reader does not know (§14).
 * Never sent.
 */
type EndReasonUnknown = {
    type: 'unknown'
}

export type EndReason =
    | EndReasonLastStanding
    | EndReasonTimeLimit
    | EndReasonHumansOusted
    | EndReasonAbandoned
    | EndReasonIdleTimeout
    | EndReasonEngineError
    | EndReasonServerRestart
    | EndReasonUnknown

/**
 * A decision answered (by a human, a bot, a standing order or a lone
 * pass).
 */
type EntryDecision = {
    /**
     * Milliseconds since the start, when the host received the
     * answer (a human's think time includes the client's pacing).
     */
    at: number
    by: By
    choice: ChoiceKey
    decision: number
    /**
     * The position it was taken on, 16 hex digits (§11; records
     * before 2.4.0 have none).
     */
    digest?: string | null
    /** Every option offered was this choice. */
    forced?: boolean
    option: number
    seat: number
    /** The options the seat was shown, when its settings hid some. */
    shown?: number[] | null
    type: 'decision'
    /** The window it was asked in (records before 2.4.0 have none). */
    window?: Window | null
}

/**
 * The seat took back its decisions from `to` on: the game continues
 * from `to`, decision numbers repeat from there, and a reader drops
 * the decision entries it takes back.
 */
type EntryUndo = {
    at: number
    seat: number
    to: number
    type: 'undo'
}

type EntrySettings = {
    at: number
    seat: number
    settings: Settings
    type: 'settings'
}

/** A command refused. */
type EntryRefused = {
    at: number
    error: Error
    seat: number
    type: 'refused'
}

/** The seat's `feedback`, at the decision it was sent during. */
type EntryFeedback = {
    at: number
    decision: number
    seat: number
    text: string
    type: 'feedback'
}

/**
 * Unlock-boundary engine snapshot emitted at the start of `turn` (from
 * 2.42.0): base64-encoded gzip-compressed JSON of the engine's
 * `TurnSnapshot`, so offline replay can resync at Turn `T+1` past a
 * localized rules change.
 */
type EntryCheckpoint = {
    decision: number
    state: string
    turn: number
    type: 'checkpoint'
}

/**
 * An entry of a later host this reader does not know: read past
 * (docs/protocol.md §14). Never written.
 */
type EntryUnknown = {
    type: 'unknown'
}

export type Entry =
    | EntryDecision
    | EntryUndo
    | EntrySettings
    | EntryRefused
    | EntryFeedback
    | EntryCheckpoint
    | EntryUnknown

/** Not the pending decision (answered already, or a stale client). */
type ErrorStale = {
    error: 'stale'
    expected: number
}

/** The pending decision is another seat's, or none is pending. */
type ErrorNotYourTurn = {
    error: 'not_your_turn'
}

/** No option with that index. */
type ErrorOption = {
    error: 'option'
    index: number
}

/**
 * A `name_card` answer without a library card of the host's (`GET
 * /cards`), or a card sent with another option.
 */
type ErrorCard = {
    error: 'card'
    id?: number | null
}

/** Nothing to take back. */
type ErrorNoUndo = {
    error: 'no_undo'
}

/** No allocation under way, or amounts it does not allow. */
type ErrorAllocation = {
    error: 'allocation'
    reason: AllocationError
}

/** No vote to cast that way. */
type ErrorNoVotes = {
    error: 'no_votes'
}

type ErrorOver = {
    error: 'over'
}

/** `join` first, with a valid token. */
type ErrorNotJoined = {
    error: 'not_joined'
}

/** Not valid JSON, or not a command. */
type ErrorMalformed = {
    error: 'malformed'
    reason: string
}

/** Too many commands: slow down. */
type ErrorRateLimited = {
    error: 'rate_limited'
}

/**
 * The seat was joined on another connection, which plays it now;
 * this one is closed (unnumbered). Do not join again from here.
 */
type ErrorSeatTaken = {
    error: 'seat_taken'
}

/**
 * An error a later host sends that this reader does not know (§14).
 * Never sent.
 */
type ErrorUnknown = {
    error: 'unknown'
}

export type Error =
    | ErrorStale
    | ErrorNotYourTurn
    | ErrorOption
    | ErrorCard
    | ErrorNoUndo
    | ErrorAllocation
    | ErrorNoVotes
    | ErrorOver
    | ErrorNotJoined
    | ErrorMalformed
    | ErrorRateLimited
    | ErrorSeatTaken
    | ErrorUnknown

/** A decision taken, by any seat, as the recipient may know it. */
type EventDecided = {
    choice: OptionView
    decision: number
    kind: 'decided'
    /** What an effect asked the choice for, as its `decision` told it. */
    purpose?: Purpose | null
    seat: number
    /**
     * The card (or minion, by its card) whose terms or effect it
     * chose, as its `decision` told it.
     */
    source?: CardRef | null
    window: Window
}

/** A decision passed by itself (the seat's settings left only a pass). */
type EventAutoPassed = {
    decision: number
    kind: 'auto_passed'
    seat: number
    window: Window
}

/**
 * The seat took back its decisions from `to` on: the client drops
 * what it showed since (the next view is the table at `to`).
 */
type EventUndone = {
    kind: 'undone'
    seat: number
    to: number
}

type EventTurn = {
    active: number
    kind: 'turn'
    turn: number
}

/**
 * The turn order reversed or restored (Reversal of Fortunes):
 * `TableView.turns_reversed`.
 */
type EventTurnOrder = {
    kind: 'turn_order'
    reversed: boolean
}

/** A phase begun (the unlock phase is its turn's `turn`). */
type EventPhase = {
    kind: 'phase'
    phase: Phase
}

/**
 * The active seat's transfers left, in its influence phase: as it
 * begins and as they change.
 */
type EventTransfers = {
    kind: 'transfers'
    left: number
}

type EventDraw = {
    crypt: boolean
    kind: 'draw'
    n: number
    seat: number
}

/**
 * A card an effect revealed to every Methuselah, from `seat`'s crypt
 * or library (`card.crypt`): a top card, a search's find: its `id`
 * told, no copy number (it stays in a hidden place, or goes face down
 * or to a hand).
 */
type EventRevealed = {
    card: Card
    kind: 'revealed'
    seat: number
}

/**
 * `seat`'s hand looked at, told to the looking Methuselah only
 * (SchreckNET, Vaticination): its cards as they stood, each `id`
 * told, no copy number, or only the replacements it drew during a
 * referendum (Slag). The look lasts while the action does; a view
 * after it hides the hand again.
 */
type EventLooked = {
    cards: Card[]
    kind: 'looked'
    seat: number
    /**
     * `library`: the top of `seat`'s library, top first — the looking
     * seat's own (Anna "Dictatrix11" Suljic) or the active Methuselah's
     * (Weirding Stone); `crypt`: the top of `seat`'s crypt (Sabbat
     * Inquisitor); `uncontrolled`: a card of `seat`'s uncontrolled
     * region (Harrod); absent, the hand.
     */
    zone?: Zone | null
}

/**
 * `seat`'s hand as the viewer sees it now, told as it turns face up
 * (`open`) or face down for them (an open hand: Aura Reading,
 * Revelations; a look): each card's face with its copy number, or its
 * back. While open, a card moving into it is told with its face.
 */
type EventHand = {
    cards: Card[]
    kind: 'hand'
    open: boolean
    seat: number
}

/**
 * A card played resolved: what its mode does (the options' curated
 * vocabulary, docs/protocol.md §7, `on` as it applies).
 */
type EventResolved = {
    card: Card
    effects?: Effect[]
    kind: 'resolved'
    seat: number
}

/** A card played canceled: still played, to the ash heap (spec §1.8.3). */
type EventCanceled = {
    card: Card
    kind: 'canceled'
    seat: number
}

type EventPool = {
    cause?: Cause | null
    delta: number
    kind: 'pool'
    pool: number
    seat: number
}

type EventBlood = {
    blood: number
    cause?: Cause | null
    delta: number
    kind: 'blood'
    minion: number
}

/** A minion or a card comes into play (on a minion, or not). */
type EventEntersPlay = {
    card: Card
    /**
     * A lasting effect whose card is in the ash heap (a marker on
     * its minion), not a card of its own: no copy.
     */
    effect?: boolean
    kind: 'enters_play'
    /** A minion, of this kind (not a card on the table). */
    minion?: MinionKind | null
    on?: number | null
    /**
     * A minion's owner, when not its controller (a vampire banished to
     * its last controller's region, Banishment): else the seat of the
     * region it came from, as the view's `owner`.
     */
    owner?: number | null
    /** Its controller. */
    seat: number
}

/**
 * A card moves from a place to another: drawn, discarded, played
 * into limbo, burned from a library, stored on a card, into play or
 * out of it (its `enters_play`/`leaves_play` the log's). `card` as
 * the recipient may know it: a back where neither place shows it.
 */
type EventCardMoves = {
    card: Card
    /**
     * Into an uncontrolled region face down, a new vampire there with
     * nothing kept: from play (The Capuchin, Anarch Convert burned), or
     * a banished vampire back face down within it (from 2.41.0:
     * Kaymakli Nightmares); else a card leaving play for it is
     * banished there, face up.
     */
    face_down?: boolean
    from: ZoneRef2
    kind: 'card_moves'
    to: ZoneRef2
}

/** A card in play moves to another minion (or off one). */
type EventMoves = {
    card: Card
    /**
     * A lasting effect whose card is in the ash heap (a marker on
     * its minion), not a card of its own: no copy.
     */
    effect?: boolean
    kind: 'moves'
    on?: number | null
}

/**
 * A minion or a card leaves play: to `to` when it went to a seat's
 * zone (a burned minion to its ash heap), contested (a vampire set
 * aside while its Methuselahs contest it, a unique card in its own
 * contest, the cards on a contested minion with it).
 */
type EventLeavesPlay = {
    card: Card
    contested?: boolean
    /**
     * A lasting effect whose card is in the ash heap (a marker on
     * its minion), not a card of its own: no copy.
     */
    effect?: boolean
    kind: 'leaves_play'
    minion?: MinionKind | null
    /**
     * Such an effect on no minion (Deploy the Hand's target counter):
     * the Methuselah whose `in_play` it leaves.
     */
    seat?: number | null
    to?: Zone | null
}

/** A minion or a card in play locked (true) or unlocked. */
type EventLocked = {
    copy: number
    kind: 'locked'
    locked: boolean
}

/**
 * The counters on a card in play (`copy`), or the blood counters on
 * an uncontrolled vampire, by its place (`slot`: another seat's is a
 * back).
 */
type EventCounters = {
    cause?: Cause | null
    copy?: number | null
    counters: number
    delta: number
    kind: 'counters'
    slot?: SlotRef | null
}

/**
 * The vandal counters on a location in play (`copy`; Dominique), apart
 * from its own counters.
 */
type EventVandalCounters = {
    cause?: Cause | null
    copy: number
    delta: number
    kind: 'vandal_counters'
    vandal: number
}

/**
 * A minion or a card in play now controlled by `seat` (The Coven's
 * predator, a minion taken).
 */
type EventController = {
    copy: number
    kind: 'controller'
    seat: number
}

/** A minion's capacity now (a card on it raising it). */
type EventCapacity = {
    capacity?: number | null
    kind: 'capacity'
    minion: number
}

/**
 * A minion's markers now (the view's `markers`), told when they
 * changed since the last view: a Red List mark, a corruption
 * counter, a lasting effect (its card told entering play too).
 */
type EventMarkers = {
    kind: 'markers'
    markers: Marker[]
    minion: number
}

/**
 * A minion's traits now (the view's `traits`), told when they
 * changed since the last view (Black Hand gained, made Red List or
 * infernal).
 */
type EventTraits = {
    kind: 'traits'
    minion: number
    traits: Trait[]
}

/**
 * A minion's live effective Disciplines and virtues now (the view's
 * `disciplines`), told when they changed since the last view.
 */
type EventDisciplines = {
    disciplines: DisciplineLevel[]
    kind: 'disciplines'
    minion: number
}

/**
 * A Methuselah's victory points now, in halves (the view's
 * `vp_halves`), told when they changed since the last view: an oust's
 * predator, the last one standing, a survivor at the time limit.
 */
type EventVictoryPoints = {
    kind: 'victory_points'
    seat: number
    vp_halves: number
}

/** A vampire's title now (absent: none). */
type EventTitle = {
    kind: 'title'
    minion: number
    title?: Title | null
}

/** A vampire's live sect now (absent: non-vampire or contested). */
type EventSect = {
    kind: 'sect'
    minion: number
    sect?: Sect | null
}

type EventTorpor = {
    /** Goes to torpor (true) or leaves it. */
    enters: boolean
    kind: 'torpor'
    minion: number
}

/** An imbued enters the incapacitated region (true) or leaves it. */
type EventIncapacitated = {
    enters: boolean
    kind: 'incapacitated'
    minion: number
}

type EventOusted = {
    kind: 'ousted'
    seat: number
}

/**
 * A withdrawal announced (§1): out of the game at the seat's next
 * unlock phase unless broken.
 */
type EventWithdrawalAnnounced = {
    kind: 'withdrawal_announced'
    seat: number
}

/**
 * The withdrawal broken: pool or a vampire's blood lost or spent, or a
 * minion of the seat in combat.
 */
type EventWithdrawalBroken = {
    kind: 'withdrawal_broken'
    seat: number
}

/**
 * Out of the game by a withdrawal: half a victory point, nothing for
 * the predator; `ousted` in the view, no `ousted` event.
 */
type EventWithdrew = {
    kind: 'withdrew'
    seat: number
}

/** The Edge goes to `seat` (absent: burned, no one holds it). */
type EventEdge = {
    kind: 'edge'
    seat?: number | null
}

type EventBlockFails = {
    kind: 'block_fails'
    minion: number
}

/**
 * The action under way was successfully blocked, told before the
 * blocker locks (for a Coterie Tactics joint block, both vampires lock
 * before the blocking vampire is chosen) and before combat begins.
 * `joint_blocker`: the second vampire of a joint block.
 */
type EventActionBlocked = {
    acting: number
    action: ActionRef
    blocker: number
    joint_blocker?: number | null
    kind: 'action_blocked'
    seat: number
}

/**
 * An action announced, decided or forced (taken by the engine itself:
 * a hunt, Elen Kamjian's bleed); its `action_ends` follows. `acting`:
 * the minion's card, numbered by its name, and `minion` its kind (it
 * may have come into play in the same run).
 */
type EventActionStarts = {
    acting: Card
    action: ActionRef
    kind: 'action_starts'
    minion: MinionKind
    seat: number
}

/**
 * Another minion of the action's Methuselah now acting in it (Mask of
 * a Thousand Faces): the action goes on as theirs, its `action_ends`
 * naming them. `acting` and `minion` as `action_starts` tells them.
 */
type EventActingChanges = {
    acting: Card
    kind: 'acting_changes'
    minion: MinionKind
    seat: number
}

/**
 * The action under way as it stands, told when it moved since the
 * last view (its step, stealth and intercept, the bleed, the seats
 * that declined to block), the view's `action`.
 */
type EventActionState = {
    action: ActionView
    kind: 'action_state'
}

type EventActionEnds = {
    acting: number
    action: ActionRef
    /** The minion that blocked it. */
    blocker?: number | null
    kind: 'action_ends'
    outcome: ActionOutcome
    seat: number
}

type EventReferendumEnds = {
    /** The political action it was called by. */
    action?: ActionRef | null
    /** A blood hunt's: the diablerist hunted. */
    hunted?: number | null
    kind: 'referendum_ends'
    outcome: ReferendumOutcome
    votes_against: number
    votes_for: number
}

/**
 * The referendum under way as it stands, told when it moved since
 * the last view (its step, terms and votes), the view's
 * `referendum`.
 */
type EventReferendumState = {
    kind: 'referendum_state'
    referendum: ReferendumView
}

type EventCombatBegins = {
    kind: 'combat_begins'
    minions: number[]
}

/**
 * The combat under way as it stands, told when it moved since the
 * last view (its round, range, each side's strike, maneuvers and
 * presses), the view's `combat`.
 */
type EventCombatState = {
    combat: CombatView
    kind: 'combat_state'
}

/**
 * A combatant's strike declared (the acting minion's first: the
 * blocker chooses knowing it); `None`: no strike.
 */
type EventStrikeDeclared = {
    kind: 'strike_declared'
    minion: number
    strike?: Strike | null
}

/**
 * A pair of strikes resolved: each side's strike and the damage it
 * dealt before prevention.
 */
type EventStrikes = {
    kind: 'strikes'
    pair: number
    range: Range
    round: number
    sides: StruckSide[]
}

type EventCombatEnds = {
    kind: 'combat_ends'
}

export type Event = {
    /** The event told in English, when the seat's settings ask for text. */
    text?: string | null
} & (
    | EventDecided
    | EventAutoPassed
    | EventUndone
    | EventTurn
    | EventTurnOrder
    | EventPhase
    | EventTransfers
    | EventDraw
    | EventRevealed
    | EventLooked
    | EventHand
    | EventResolved
    | EventCanceled
    | EventPool
    | EventBlood
    | EventEntersPlay
    | EventCardMoves
    | EventMoves
    | EventLeavesPlay
    | EventLocked
    | EventCounters
    | EventVandalCounters
    | EventController
    | EventCapacity
    | EventMarkers
    | EventTraits
    | EventDisciplines
    | EventVictoryPoints
    | EventTitle
    | EventSect
    | EventTorpor
    | EventIncapacitated
    | EventOusted
    | EventWithdrawalAnnounced
    | EventWithdrawalBroken
    | EventWithdrew
    | EventEdge
    | EventBlockFails
    | EventActionBlocked
    | EventActionStarts
    | EventActingChanges
    | EventActionState
    | EventActionEnds
    | EventReferendumEnds
    | EventReferendumState
    | EventCombatBegins
    | EventCombatState
    | EventStrikeDeclared
    | EventStrikes
    | EventCombatEnds
)

export type GameResult = {
    /**
     * The engine's failure, when it failed: message, location, backtrace;
     * for a game a restart ended, why its record did not read to its end.
     */
    failure?: string | null
    reason: EndReason
    /**
     * The turn the game ended on (for a game a restart ended, the turn
     * its record reads to); absent in records before 1.7.0.
     */
    turns?: number | null
    vp_halves: number[]
    winner?: number | null
}

export type InPlayView = {
    card: Card
    contested?: boolean
    controller: number
    counters?: number
    locked: boolean
    /** Cards stored on it (face down ones hidden to others), top last. */
    stored?: Card[]
    /** Vandal counters (Dominique), apart from its own. */
    vandal?: number
}

/** The answer to `join`. */
export type Joined = {
    /** The engine's version: its commit. */
    engine: string
    game: string
    /** Seconds without a command before the game pauses (`idle_timeout`). */
    idle_timeout?: number | null
    /** `PROTOCOL_VERSION` of the host. */
    protocol: string
    /** The seat taken (`None` for a public spectator). */
    seat?: number | null
    seats: SeatInfo[]
    settings: Settings
    /** True when joined with the spectator token (read-only public view). */
    spectator?: boolean
    view: TableView
}

/**
 * Public state on a minion beyond blood and cards: counters, marks,
 * effects lasting a while.
 */
export type Marker = {
    /** The card it comes from. */
    card?: number | null
    kind: MarkerKind
    n?: number | null
    /** The Methuselah it belongs to (corruption counters). */
    seat?: number | null
    /** English, when the seat's settings ask for text. */
    text?: string | null
}

/** Public state on a minion beyond blood and cards. */
export type MarkerKind =
    | 'hostage'
    | 'nightmare'
    | 'torture'
    | 'disease'
    | 'title_contested'
    | 'expelled'
    | 'corruption'
    | 'effect'
    | 'red_list_mark'
    | 'pact'
    | 'taint'
    | 'out_of_play'
    | 'contested'
    | 'burn_counters'
    | 'founder_counters'
    | 'transfusion_counters'
    | 'research_counters'
    | 'seduction_counters'
    | 'status_counters'
    | 'allegiance_counters'
    | 'derangement_counters'
    | 'trap_counters'
    | 'pathos_counters'
    | 'unknown'

export type MinionKind = 'vampire' | 'ally' | 'token' | 'created' | 'imbued' | 'unknown'

/** A minion: named by its card's copy everywhere (options, events). */
export type MinionView = {
    /** Blood (a vampire) or life (an ally). */
    blood: number
    capacity?: number | null
    card: Card
    cards: InPlayView[]
    contested?: boolean
    /**
     * Its live effective Disciplines and virtues (printed, gained, granted,
     * or lent), absent while contested.
     */
    disciplines?: DisciplineLevel[]
    kind: MinionKind
    locked: boolean
    markers?: Marker[]
    name: string
    /** The Methuselah whose ash heap it goes to, when not its controller. */
    owner?: number | null
    /**
     * Its live sect (printed, overridden, or considered), absent for
     * non-vampires or while contested.
     */
    sect?: Sect | null
    /** Cards stored on it face down (Hukros), hidden to others, top last. */
    stored?: Card[]
    title?: Title | null
    /** Its traits as they stand (Black Hand gained included). */
    traits?: Trait[]
}

/**
 * A card's mode: the printed line it is played from, at which
 * Disciplines and levels, as which card type.
 */
export type Mode = {
    /**
     * What sets it apart from the other modes its printed line splits
     * into (the card's own, offered or not): its effects not all of them
     * have. Empty for a line not split.
     */
    apart?: Effect[]
    /**
     * The card type it is played as, for a card of several types:
     * `action`, `action_modifier`, `reaction`, `combat`, `reflex`…
     */
    card_type?: string | null
    /** Empty for a card without Discipline requirement. */
    disciplines?: DisciplineLevel[]
    index: number
    /**
     * The printed line (one line may split into several modes, told
     * apart by the option's `effects`).
     */
    line: number
}

/** Whom an effect applies to, from the option. */
export type On =
    | 'target'
    | 'host'
    | 'actor'
    | 'acting'
    | 'chosen'
    | 'card'
    | 'uncontrolled'
    | 'prey'
    | 'unknown'

/** What an option does (the engine's choice kinds). */
export type OptionKind =
    | 'pass'
    | 'edge_pool'
    | 'pay_contest'
    | 'yield_contest'
    | 'play'
    | 'use_ability'
    | 'resolve_rider'
    | 'resolve_printed'
    | 'burn_in_play'
    | 'burn_pool'
    | 'burn_blood_from'
    | 'set_x'
    | 'discard'
    | 'find_card'
    | 'take_from'
    | 'slot'
    | 'ash_vampire'
    | 'draw_library'
    | 'draw_stored'
    | 'bottom'
    | 'take_equipment'
    | 'take_action'
    | 'declare_block'
    | 'pay_rescue'
    | 'cast_votes'
    | 'cast_edge'
    | 'cast_card_vote'
    | 'burn_for_vote'
    | 'allocate_to'
    | 'choose_seat'
    | 'choose_minion'
    | 'choose_clan'
    | 'choose_circle'
    | 'choose_discipline'
    | 'choose_card'
    | 'allocate_to_card'
    | 'transfer'
    | 'draw_crypt'
    | 'influence_out'
    | 'merge'
    | 'hand_strike'
    | 'use_maneuver'
    | 'use_press'
    | 'use_prevent'
    | 'pay_block_toll'
    | 'pay_to_cancel'
    | 'strike_combat_ends'
    | 'round_strike'
    | 'take_damage_after_resolution'
    | 'committed_strike'
    | 'burn_weapon_strike'
    | 'employ_from_hand'
    | 'burn_blood_for_intercept'
    | 'unlock_for_blood'
    | 'unlock_infernal'
    | 'continue_action'
    | 'gain_strength'
    | 'burn_blood_to_avoid'
    | 'burn_corruption_to_fail'
    | 'burn_corruption_to_unlock'
    | 'diablerise'
    | 'cancel_combat'
    | 'name_card'
    | 'transfer_back'
    | 'withdraw_from_game'
    | 'follow_path'
    | 'skip_turn'
    | 'torpor_after_resolution'
    | 'meet_as'
    | 'end_combat'
    | 'cast_granted_votes'
    | 'version'
    | 'unknown'

/**
 * An option offered: its index (what an answer names), what it is, and
 * what it does.
 */
export type OptionView = {
    /** An ability's: how many its source has (`key.ability` says which). */
    abilities?: number | null
    /** Which of a card's abilities, when it has several. */
    ability?: number | null
    /** The action a minion takes (`take_action`). */
    action?: ActionKind | null
    /** The minion playing the card, using the ability, taking the action. */
    actor?: number | null
    /** An amount: blood, pool, votes, X, points. */
    amount?: number | null
    /**
     * An ability's: what sets it apart from its source's other abilities,
     * offered or not (its effects not all of them have, alike on every
     * option of the ability, whatever its actor or target). Empty for a
     * lone ability, or one its effects do not tell apart: then its number.
     */
    apart?: Effect[]
    /** The blood an ability moves onto (+) or off (−) the vampire it is on. */
    blood?: number | null
    /** The card played, used, taken, discarded or named. */
    card?: CardRef | null
    /**
     * Copies of this card in the searched pool represented by a deduplicated
     * `find_card` option when > 1 (offered `Decision.options` only).
     */
    count?: number | null
    /**
     * What taking it does when its key does not say: a cost, what a
     * chosen Methuselah or minion gets, an ability's effects, what a
     * pass lets happen.
     */
    effects?: Effect[]
    /** For or against a referendum. */
    favor?: boolean | null
    /**
     * The engine's index: stable while the decision is pending, even when
     * the seat's settings hide other options.
     */
    index: number
    kind: OptionKind
    /**
     * True when the engine classifies this offered option as cycle/no-effect
     * noise (`OptionRelevance::Noise(_)`), e.g. out-of-moment wakes or
     * unneeded denials.
     */
    low_impact?: boolean
    /**
     * The minion the option is about otherwise (blocker, voter, payer,
     * the vampire an ability is on).
     */
    minion?: number | null
    /** The mode a card is played in (`play`). */
    mode?: Mode | null
    /**
     * An uncontrolled vampire the option names, by its place (its card
     * face down to the others: `target` names its copy only to who
     * sees it).
     */
    slot?: SlotRef | null
    target?: Target | null
    /** The option in English, when the seat's settings ask for text. */
    text?: string | null
    /** An ability's: who uses it, a minion or the Methuselah with none. */
    user?: User | null
    /** A clan, a Discipline, a circle chosen: its snake_case id. */
    value?: string | null
    /** Where a card chosen by name comes from (a search). */
    zone?: ZoneRef | null
}

export type Over = {
    reason: EndReason
    view: TableView
    /** Per seat, in halves of a victory point. */
    vp_halves: number[]
    /**
     * The game's winner: the most victory points, at least 2 of them,
     * alone.
     */
    winner?: number | null
}

/** The active Methuselah's phase. */
export type Phase = 'unlock' | 'master' | 'minion' | 'influence' | 'discard' | 'over' | 'unknown'

type PlayerHuman = {
    settings?: Settings
    type: 'human'
}

/**
 * A bot, by profile name: one the host offers (`/version` lists them):
 * `network`, or a scripted style (`aggro_bleed`, `wall`, `random`).
 */
type PlayerBot = {
    profile: string
    type: 'bot'
}

/**
 * An external agent playing over the same WebSocket protocol with its own
 * one-time claim code and seat token, recorded as `external_agent`.
 */
type PlayerExternalAgent = {
    settings?: Settings
    type: 'external_agent'
}

export type Player = PlayerHuman | PlayerBot | PlayerExternalAgent

/**
 * Interactive prompting policy for a seat (`Settings::prompt_mode`,
 * docs/protocol.md §8).
 */
export type PromptMode = 'all' | 'smart'

/**
 * What a choice an effect asks is for (the engine's interrupt): with
 * `source`, what the decision chooses. Open: a later engine adds more.
 */
export type Purpose =
    | 'move_card_to_titled'
    | 'move_off_burned_bearer'
    | 'secret_number'
    | 'search_equip_for'
    | 'put_in_play_search'
    | 'move_card_to_oldest'
    | 'may_prevent_for_blood'
    | 'shortfall_picks'
    | 'may_unlock'
    | 'give_card_to'
    | 'give_blood'
    | 'move_between'
    | 'diablerie_equipment'
    | 'pay_or_burn'
    | 'lock_or_discard'
    | 'blood_or_burned'
    | 'replacement'
    | 'draw_up'
    | 'draws'
    | 'bottom'
    | 'store_search'
    | 'entry_burn'
    | 'entry_remove_or_burn'
    | 'block_toll'
    | 'cancel_attempt'
    | 'margin_pool'
    | 'margin_blood'
    | 'minion_of'
    | 'corruption_owner'
    | 'avoid_damage'
    | 'discard_from_hand_of'
    | 'reorder'
    | 'discard_chosen'
    | 'remove_from_ash'
    | 'discipline_search'
    | 'may_draw_extra'
    | 'pursuit_draw'
    | 'pursuit_discard'
    | 'purge_pick'
    | 'steal_up_to'
    | 'move_blood_up_to'
    | 'ally_search'
    | 'remove_uncontrolled'
    | 'choose_for_card'
    | 'exchange_anarch'
    | 'pool_for_card'
    | 'lock_for_pool'
    | 'steal_for_corruption'
    | 'make_anarch'
    | 'burn_blood_to_anarch'
    | 'gain_victim_discipline'
    | 'may_join_combat'
    | 'move_clot'
    | 'clot_fate'
    | 'award_trophy'
    | 'take_chosen'
    | 'choose_card_circle'
    | 'burn_or_fail'
    | 'prey_slot_half'
    | 'may_new_combat'
    | 'swap_equip_from_prey'
    | 'ashur_picks'
    | 'becomes_anarch'
    | 'anarch_convert'
    | 'uncontrolled_blood'
    | 'lock_or_pay'
    | 'pool_or_vampire'
    | 'pool_or_no_transfers'
    | 'blood_or_camarilla'
    | 'store_own_ash'
    | 'stored_to_library_top'
    | 'library_to_hand'
    | 'crypt_search'
    | 'crypt_top_pick'
    | 'prey_slot_to_pool'
    | 'distribute_from'
    | 'circle_blood'
    | 'pool_to_vampires'
    | 'base_search'
    | 'choose_circle'
    | 'ally_from_ash'
    | 'may_recycle_canceled'
    | 'name_uncontrolled'
    | 'name_slot_pair'
    | 'beast_disciplines'
    | 'store_prey_ash'
    | 'name_own_ash_card'
    | 'name_ash_vampire'
    | 'name_ash_pair'
    | 'may_put_on'
    | 'may_add_counter'
    | 'may_store_aim'
    | 'may_bottom_top'
    | 'may_torture'
    | 'may_gain_pool'
    | 'may_gain_hand_size'
    | 'ready_titled_left'
    | 'name_master_discipline'
    | 'name_ash_equipment'
    | 'store_own_hand'
    | 'store_up_to'
    | 'buy_title'
    | 'move_for_blood'
    | 'redraw'
    | 'gain_conviction'
    | 'burn_convictions'
    | 'x_convictions'
    | 'avenge_imbued'
    | 'name_conviction'
    | 'power_search'
    | 'may_cancel_combat'
    | 'put_found_on'
    | 'reduction_at_resolution'
    | 'dual_form_kept'
    | 'ash_to_library_top'
    | 'ash_to_library_bottom'
    | 'cut_library'
    | 'retake_from_ash'
    | 'may_lock_for_blood'
    | 'may_burn_looked_master'
    | 'may_move_blood'
    | 'may_fail_action'
    | 'may_lock_to_fight'
    | 'search_onto'
    | 'hand_card_away'
    | 'exchange_looked'
    | 'may_burn_for_block'
    | 'may_bottom_looked'
    | 'may_return_discards'
    | 'burn_over_capacity'
    | 'burn_from_library_top'
    | 'crypt_to_ready'
    | 'steal_from_slot'
    | 'blood_for_votes'
    | 'store_from_ash_of'
    | 'blood_to_card_up_to'
    | 'may_lock_card_for_block'
    | 'blood_or_pool'
    | 'replace_from_research'
    | 'placed_discipline'
    | 'research_search'
    | 'may_burn_edge_for_pool'
    | 'library_to_top'
    | 'second_copy_onto'
    | 'return_before_burn'
    | 'redirect_first'
    | 'drain_before_steals'
    | 'draw_up_to'
    | 'bind_location'
    | 'may_mill_copy'
    | 'burn_order'
    | 'may_skip_turn'
    | 'looked_to_hand'
    | 'masters_from_hand'
    | 'may_take_title'
    | 'may_take_edge'
    | 'torpor_massacre'
    | 'take_counters_up_to'
    | 'guess_number'
    | 'bid'
    | 'named_x'
    | 'may_burn_blood_to_burn_pool'
    | 'name_any_ash_minion'
    | 'represent_picks'
    | 'burn_copies_pick'
    | 'replace_from_ash'
    | 'may_burn_instead_of_unlock'
    | 'may_burn_ally_for_location'
    | 'counter_destination'
    | 'may_burn_weapon'
    | 'may_set_next_range'
    | 'block_would_succeed'
    | 'may_gain_blood'
    | 'keep_spent_blood'
    | 'burn_replacement'
    | 'pool_or_minion_burned'
    | 'rock_paper_scissors'
    | 'may_lock_to_discard_looked'
    | 'entry_remove_for_life'
    | 'blood_or_no_strike'
    | 'name_action_discipline'
    | 'named_onto_or_damage'
    | 'damage_voter_for_blood'
    | 'may_discard_for_block'
    | 'may_take_aggravated_as_normal'
    | 'retainer_burns_weapon_or_damage'
    | 'master_from_hand_or_burn'
    | 'may_burn_blood_to_peek'
    | 'combat_stand_in'
    | 'retainer_search'
    | 'burn_blood_up_to'
    | 'favor_auction'
    | 'contest_payment'
    | 'extra_hires'
    | 'may_join_sect'
    | 'burn_locations_for_pool'
    | 'placed_clan'
    | 'retainer_damage_order'
    | 'may_move_edge_pool'
    | 'name_ash_retainer'
    | 'may_hunt_blood_to_pool'
    | 'found_version'
    | 'may_discard_to_keep'
    | 'boon_auction'
    | 'hide_one_card'
    | 'look_prey_slot'
    | 'may_lock_for_discipline_search'
    | 'coerced_side'
    | 'played_card_to_hand'
    | 'name_target_ash_card'
    | 'may_cancel_hunting_ground'
    | 'may_gain_pool_for_card'
    | 'may_ready_chosen'
    | 'choose_uncontrolled_for_card'
    | 'action_x'
    | 'may_put_discarded_on_actor'
    | 'prey_replacement'
    | 'equip_from_hand_on_entry'
    | 'name_clan'
    | 'time_auction'
    | 'remove_clan_vampire_or_burn'
    | 'may_prevent_out_of_combat'
    | 'may_save_empty_location'
    | 'unknown'

export type Range = 'close' | 'long' | 'unknown'

export type Recipient = {
    cap?: number | null
    /** What one point does to it ("burns 1 pool": `pool`, `n` −1). */
    effects?: Effect[]
    to: Target
}

export type ReferendumOutcome = 'passes' | 'fails' | 'canceled' | 'unknown'

export type ReferendumStep = 'terms' | 'polling' | 'shortfall' | 'choose' | 'unknown'

export type ReferendumView = {
    /**
     * Standing prisci sub-referendum ballots against (strict majority adds
     * the 3-vote prisci block to `votes_against`).
     */
    ballots_against?: number
    /**
     * Standing prisci sub-referendum ballots in favor (strict majority adds
     * the 3-vote prisci block to `votes_for`).
     */
    ballots_for?: number
    caller: number
    /** The calling minion, if any (a blood hunt's has none). */
    calling?: number | null
    /** The political card (or what calls it). */
    card?: number | null
    step: ReferendumStep
    terms: Terms
    /** Every vote cast so far, in order. */
    votes: Vote[]
    /**
     * Standing votes against (including the 3-vote prisci block, live
     * multipliers, and coalition withdrawals).
     */
    votes_against: number
    /**
     * Standing votes in favor (including the 3-vote prisci block, live
     * multipliers, and coalition withdrawals).
     */
    votes_for: number
}

/** What a chosen minion or Methuselah becomes for the card choosing it. */
export type Role =
    | 'does_not_unlock'
    | 'unblockable_non_bleed'
    | 'chosen'
    | 'anarch'
    | 'expelled'
    | 'camarilla'
    | 'unknown'

/** One interactive seat's one-time claim code (`POST /games`). */
export type SeatClaim = {
    /**
     * One-time claim code exchanged at `POST /games/{game}/claim` for a
     * private seat token.
     */
    claim: string
    seat: number
}

export type SeatInfo = {
    /** The bot profile; absent for a human or external agent. */
    bot?: string | null
    /** Whether an interactive seat is currently connected; absent for a bot. */
    connected?: boolean | null
    kind: SeatKind
    name: string
}

/** Who controls a seat at the table (`SeatInfo::kind`). */
export type SeatKind = 'human' | 'bot' | 'external_agent' | 'unknown'

export type SeatSpec = {
    /**
     * Left out (or empty) on a bot seat, the server deals one (at two seats a
     * two-player list): no vampire shared with another seat but Anarch Convert
     * and one other at 1–2 copies (protocol §10 `POST /games`).
     */
    deck?: Record<string, number>
    /**
     * Shown to the table; a human seat's is not recorded (records say
     * "human").
     */
    name: string
    player: Player
}

export type SeatView = {
    ash_heap: Card[]
    /** Top last. */
    crypt: Card[]
    edge: boolean
    hand: Card[]
    /** Cards in play the seat controls on no minion. */
    in_play: InPlayView[]
    /**
     * Imbued that lost their last life, controlled, not ready, a life
     * gained there keeping them in it (rulebook "Appendix: Imbued Rules"
     * 5).
     */
    incapacitated?: MinionView[]
    /** Top last. */
    library: Card[]
    /** Cards the seat is playing, not resolved yet. */
    limbo: Card[]
    name: string
    /** Out of the game: ousted, or withdrawn (`withdrew`). */
    ousted: boolean
    pool: number
    predator: number
    prey: number
    ready: MinionView[]
    removed: Card[]
    /**
     * The research area (Research): face down, the cards seen by the
     * seat only, backs to the others.
     */
    research?: Card[]
    seat: number
    /**
     * A shattered counter: the pool burned each unlock phase (Shatter
     * the Gate); omitted with none.
     */
    shattered?: number
    torpor: MinionView[]
    /**
     * Library cards in the uncontrolled region with training counters
     * (Web of Knives Recruit), out of play: `counters` the training
     * counters.
     */
    training?: InPlayView[]
    uncontrolled: SlotView[]
    /**
     * Victory points, in halves of a point (a survivor at the time limit
     * scores 1 half).
     */
    vp_halves: number
    /** A withdrawal announced and not broken (§1). */
    withdrawing?: boolean
    /** Out of the game by a withdrawal. */
    withdrew?: boolean
}

/** A vampire's sect (rulebook "Vampiric Sects"). */
export type Sect = 'camarilla' | 'anarch' | 'independent' | 'sabbat' | 'laibon' | 'unknown'

/**
 * A seat's preferences (fields left out take their default); changed during
 * the game by `Command::Settings` (docs/protocol.md §8).
 */
export type Settings = {
    /** Interactive prompting policy (`all` or `smart`, default `all`). */
    prompt_mode?: PromptMode
    /**
     * Per-window stop / auto-pass overrides: absent windows follow
     * `prompt_mode`.
     */
    stops?: Record<string, StopMode>
    /**
     * English renderings beside the data (`text` on options, events, markers,
     * strikes; a decision's `prompt`): for a client that does not compose its
     * own.
     */
    text?: boolean
    /**
     * Table views sent on every step (bots' included: a client animating each
     * move) or only with the seat's decisions and the game's end.
     */
    views?: Views
}

/**
 * Some settings to change; the others stay. In `stops`, a `null` value clears
 * that window's override back to `prompt_mode`.
 */
export type SettingsPatch = {
    prompt_mode?: PromptMode | null
    stops?: Record<string, StopMode | null> | null
    text?: boolean | null
    views?: Views | null
}

/**
 * A vampire of `seat`'s uncontrolled region, by its position in the
 * view's `uncontrolled`.
 */
export type SlotRef = {
    seat: number
    slot: number
}

export type SlotView = {
    /** A banished vampire, waiting to be influenced out again. */
    banished?: boolean
    card: Card
    /** The cards it carries there, out of play until it returns. */
    cards?: Card[]
    counters: number
}

/**
 * Per-window stop / auto-pass override (`Settings::stops`,
 * docs/protocol.md §8).
 */
export type StopMode = 'stop' | 'auto_pass' | 'unknown'

export type Strike = {
    aggravated?: boolean
    /** The card it comes from (a weapon, a strike card). */
    card?: number | null
    kind: StrikeKind
    /**
     * Damage or blood stolen; in a combat, a damage strike's: what it
     * inflicts now if it lands, before prevention.
     */
    n?: number | null
    ranged?: boolean
    /** Resolved this pair: its damage, before prevention. */
    resolved?: number | null
    /** English, when the seat's settings ask for text. */
    text?: string | null
}

export type StrikeKind =
    | 'hand'
    | 'melee'
    | 'dodge'
    | 'combat_ends'
    | 'damage'
    | 'steal_blood'
    | 'torpor_or_burn'
    | 'torpor'
    | 'burn_weapon'
    | 'burn_equipment'
    | 'ranged_burn_equipment'
    | 'corrupt'
    | 'card_effect'
    | 'steal_weapon'
    | 'burn_life'
    | 'steal_equipment'
    | 'steal_minion'
    | 'unknown'

export type StruckSide = {
    /**
     * The damage the side inflicts this pair, before prevention: its
     * strike's, its retainers' and environmental damage.
     */
    damage: number
    minion: number
    strike?: Strike | null
    /** The strike's share of `damage`. */
    strike_damage?: number
}

export type TableView = {
    action?: ActionView | null
    active: number
    combat?: CombatView | null
    /** The next decision's number. */
    decision: number
    phase: Phase
    referendum?: ReferendumView | null
    seats: SeatView[]
    /** The active seat's transfers left, during its influence phase. */
    transfers?: number | null
    /** Game turn, from 1. */
    turn: number
    /**
     * Turns go to the right, to each seat's predator (Reversal of
     * Fortunes); the prey is still to the left.
     */
    turns_reversed?: boolean
    /** The viewing seat; absent: every card shown (records, tests). */
    viewer?: number | null
}

type TargetSeat = {
    kind: 'seat'
    seat: number
}

type TargetCard = {
    copy: number
    kind: 'card'
}

/**
 * What an action or an option is aimed at: a Methuselah, or a card on
 * the table (a minion, an uncontrolled vampire, a card in play).
 */
export type Target = TargetSeat | TargetCard

/** A deck measured, with its decklist. */
export type TaughtDeck = {
    /** The event's day, `YYYY-MM-DD`. */
    date: string
    /** The event it won. */
    event: string
    /** Games played with it. */
    games: number
    /** The decklist, as `GET /catalog` gives it. */
    list: Record<string, number>
    /** The deck's name in `GET /catalog`. */
    name: string
    /** The deck's own name: `name` without its ` (event, date)`. */
    title: string
    /** Its TWDA id. */
    twda: string
    /** Its victory points a game. */
    vp: number
    /**
     * Its share of the victory points scored at its tables: 0.25 is
     * even at four seats.
     */
    vp_share: number
    /** Games it won. */
    wins: number
}

/** The served weights' measure, weakest deck first. */
export type TaughtDecks = {
    /** By `vp_share`, the lowest first. */
    decks: TaughtDeck[]
    /** The engine commit the games ran on. */
    engine: string
    /**
     * How, in one line: the deck at one seat, the weights on precons at
     * the others, the games a deck.
     */
    measure: string
    /** The day measured, `YYYY-MM-DD`. */
    measured: string
    /** The SHA-256 of the weights measured: `GET /version`'s `weights`. */
    weights: string
}

/** A referendum's terms chosen so far. */
export type Terms = {
    allocated?: Allocated[]
    cards?: number[]
    /** Snake_case clan id. */
    clan?: string | null
    /** What the chosen `seats` or `cards` get if the referendum passes. */
    effects?: Effect[]
    /**
     * The Methuselahs points are still to be allocated to, in order: the
     * first is allocated to now, the last gets the rest.
     */
    pending?: number[]
    seats?: number[]
}

/** A vampire's title. */
export type Title = {
    /**
     * `primogen`, `prince`, `baron`, `justicar`, `inner_circle`,
     * `archbishop`, `bishop`, `cardinal`, `priscus`, `regent`, `magaji`,
     * `independent`, `laibon` or `camarilla` (a unique title named in
     * `of`), `votes` (a title by its votes only).
     */
    id: string
    /**
     * The city (a prince, a baron, an archbishop), the clan (a justicar,
     * the Inner Circle) or an independent, Laibon or Camarilla title's
     * name.
     */
    of?: string | null
    /**
     * Its votes, when the title says them (`independent`, `laibon`,
     * `camarilla`, `votes`).
     */
    votes?: number | null
}

/**
 * A minion's trait (rulebook "Traits"), printed or gained; a trait
 * with a parameter (Slave, a circle) is not one of them.
 */
export type Trait =
    | 'black_hand'
    | 'infernal'
    | 'red_list'
    | 'blood_cursed'
    | 'scarce'
    | 'sterile'
    | 'seraph'
    | 'path_of_caine'
    | 'path_of_cathari'
    | 'path_of_death_and_the_soul'
    | 'path_of_power_and_the_inner_voice'
    | 'unknown'

type UserMethuselah = {
    kind: 'methuselah'
    seat: number
}

type UserMinion = {
    copy: number
    kind: 'minion'
}

/**
 * Who uses an ability: a minion (the option's `actor` when it has one,
 * else the minion the card is on, the ally it is, the vampire whose text
 * it is), or a Methuselah with none (a master's, a location's, a
 * vampire's text its controller's prey uses).
 */
export type User = UserMethuselah | UserMinion

export type Views = 'decisions' | 'steps'

export type Vote = {
    /** Prisci sub-referendum ballots cast alongside `n`. */
    ballots?: number
    /** An abstention: not tallied. */
    canceled?: boolean
    /** The minion or card in play casting it. */
    copy?: number | null
    favor: boolean
    n: number
    seat: number
    source: VoteSource
}

/** Where votes come from. */
export type VoteSource =
    | 'edge'
    | 'vampire'
    | 'printed'
    | 'card'
    | 'in_play'
    | 'pool'
    | 'granted'
    | 'unknown'

/**
 * The votes and prisci ballots the seat can cast now each way, all at once
 * with `Command::VoteAll` (its vampires', its calling card's, and any card-
 * granted votes).
 */
export type VoteTotals = {
    against: number
    /** Prisci sub-referendum ballots castable against. */
    ballots_against?: number
    /** Prisci sub-referendum ballots castable in favor. */
    ballots_favor?: number
    favor: number
}

/** What an effect waits on. */
export type When = 'successful' | 'bleed_successful' | 'unknown'

/** The window a decision is asked in. */
export type Window =
    | 'unlock_abilities'
    | 'master_phase'
    | 'minion_phase'
    | 'action_as_announced'
    | 'action_after_resolution'
    | 'action_would_be_successful'
    | 'action_blocks_declined'
    | 'action_blocked'
    | 'action_after_combat'
    | 'torpor_block'
    | 'rescue_cost'
    | 'entry_effect'
    | 'block_toll'
    | 'distribution'
    | 'blood_hunt_polling'
    | 'referendum_terms'
    | 'referendum_polling'
    | 'discard_down'
    | 'action_terms'
    | 'library_search'
    | 'action_exchange'
    | 'draw'
    | 'bottom_cards'
    | 'influence_transfers'
    | 'discard_phase'
    | 'combat_before_range'
    | 'combat_determine_range'
    | 'combat_before_strikes'
    | 'combat_strike'
    | 'combat_before_resolution'
    | 'combat_prevention'
    | 'combat_prevention_allocation'
    | 'combat_additional_strikes'
    | 'combat_press'
    | 'combat_end_of_round'
    | 'play_terms'
    | 'rider_terms'
    | 'phase_impulse'
    | 'card_as_played'
    | 'action_block'
    | 'resolution_choice'
    | 'unknown'

/** A seat's zone. */
export type Zone =
    | 'crypt'
    | 'library'
    | 'hand'
    | 'ash_heap'
    | 'removed'
    | 'uncontrolled'
    | 'ready'
    | 'torpor'
    | 'in_play'
    | 'limbo'
    | 'stored'
    | 'training'
    | 'incapacitated'
    | 'research'
    | 'unknown'

export type ZoneRef = {
    seat: number
    zone: Zone
}

/**
 * A seat's zone, and the card or minion a card is on (stored on a card,
 * in play on a minion).
 */
export type ZoneRef2 = {
    /**
     * The card it is stored on (`stored`), the minion it is on
     * (`in_play`).
     */
    on?: number | null
    /**
     * The place's holder as the card moved: a zone's seat, a card's
     * controller, a minion's (the minion's for a card on it).
     */
    seat: number
    /**
     * In an uncontrolled region (`from`: the one it leaves, `to`: the
     * one it goes to): its place there, from the first, the moves told
     * before it applied.
     */
    slot?: number | null
    zone: Zone
}
