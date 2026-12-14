/**
 * Checks the log rows built from hand-written log entries : turn and phase separators, author
 * blocks, grouped counter changes and their texts, what a single Undo takes back, the standing
 * details of a pool change, the lines an engine undo takes back, the windows ( actions, combats,
 * referendums ), and the reuse of unchanged rows. Run it after any change to the logs :
 *
 *     npm run log:check
 *
 * Prints each failing case with the rows expected and built, exits with 1 on a failure.
 */

import { LogDetail, LogEntry, LogGroup, LogWindowKind } from '@/shared/types/history.ts'
import { PlayerOid } from '@/shared/types/model.ts'
import { Player } from '@/shared/model/Player.ts'
import { standingDetails } from '@/shared/state/history/mutationLog.ts'
import { GameMutationId, GameMutationName } from '@/shared/state/gameMutations.ts'
import { AMOUNT_LOG_PLACEHOLDER, CARD_LOG_PLACEHOLDER } from '@/shared/const/game.ts'
import {
    buildLogRows,
    groupLineText,
    groupTotal,
    isLinked,
    LineRow,
    LogRow,
    PhaseRow,
    reuseLogRows,
    rowEntries,
    TurnRow,
    undoLink,
    WindowItem,
    WindowRow,
    windowLineCount,
} from '@/client/ui/ingame/rightColumn/log/logRows.ts'
import { joinsUndoGroup, signedAmount } from '@/shared/state/history/logEntries.ts'
import { HistoryStore } from '@/shared/state/history/historyStore.ts'
import { type I18NMessage, msg } from '@/shared/i18n/message.ts'
import { englishText } from '@/shared/i18n/english.ts'

/**
 * Entries
 */

const UNLOCK = 0
const MASTER = 1
const MINION = 2
const DISCARD = 4

// Where the game is, for the entries written next
const game: {
    turn: number
    phase: number
    author: string
    activePlayer?: PlayerOid
    nextId: number
} = { turn: 1, phase: UNLOCK, author: 'Alice', nextId: 1 }

function entry(
    message: string | I18NMessage,
    mutationName: GameMutationName,
    extra: Partial<LogEntry> = {},
): LogEntry {
    return {
        text: '',
        message: typeof message === 'string' ? msg('log.raw', { text: message }) : message,
        timestamp: new Date(0),
        authorName: game.author,
        authorColorRgba: 'rgba(0, 0, 0, 1)',
        mutationId: game.nextId++ as GameMutationId,
        mutationName,
        turnNumber: game.turn,
        turnPhaseIndex: game.phase,
        activePlayerOid: game.activePlayer,
        ...extra,
    }
}

function by(author: string): void {
    game.author = author
}

function goToTurn(turn: number): LogEntry {
    const isRewind = turn < game.turn
    game.turn = turn
    game.phase = isRewind ? DISCARD : UNLOCK
    return entry(`${isRewind ? 'Back' : 'Advance'} to turn ${turn}`, 'goToTurn')
}

function goToPhase(phase: number): LogEntry {
    game.phase = phase
    return entry('Go to phase', 'goToTurnPhase')
}

function undo(
    undone: LogEntry,
    text: string | I18NMessage,
    extra: Partial<LogEntry> = {},
): LogEntry {
    return entry(text, undone.mutationName ?? 'changePool', {
        cancelsMutationId: undone.mutationId,
        ...extra,
    })
}

function counter(key: string, amount: number, message: I18NMessage): Partial<LogEntry> {
    const group: LogGroup = { key, amount }
    return { group, message }
}

function poolMessage(amount: number): I18NMessage {
    return msg('log.changePool', { amount: signedAmount(amount), player: 'P' })
}

function pool(amount: number): LogEntry {
    return entry('', 'changePool', counter('pool', amount, poolMessage(amount)))
}

function influence(amount: number): LogEntry {
    const id = amount < 0 ? 'log.retro' : 'log.influence'
    return entry(
        '',
        'influence',
        counter(
            'influence',
            amount,
            msg(id, { count: Math.abs(amount), card: CARD_LOG_PLACEHOLDER }),
        ),
    )
}

function drawLibrary(): LogEntry {
    return entry('', 'drawLibrary', counter('draw', 1, msg('log.drawLibrary', { count: 1 })))
}

function withdraw(withdraws: boolean): LogEntry {
    return entry(
        msg(withdraws ? 'log.withdrawFromGame' : 'log.backInGame', { player: 'P' }),
        'withdraw',
    )
}

function timeLimit(): LogEntry {
    return entry(msg('log.timeLimit'), 'timeLimit')
}

function lock(isLocked: boolean): LogEntry {
    return entry(
        msg(isLocked ? 'log.lock' : 'log.unlock', { card: CARD_LOG_PLACEHOLDER }),
        'setLock',
        {
            group: { key: 'lock', amount: isLocked ? 1 : -1, isToggle: true },
        },
    )
}

function action(text: string): LogEntry {
    return entry(text, 'moveCardToRegion')
}

function chat(text: string): LogEntry {
    return {
        text,
        timestamp: new Date(0),
        authorName: game.author,
        authorColorRgba: 'rgba(0, 0, 0, 1)',
    }
}

// What the rules engine says : no mutation behind it, stamped with the turn and phase
function engine(text: string): LogEntry {
    return {
        text: '',
        engineText: text,
        timestamp: new Date(0),
        authorName: game.author,
        authorColorRgba: 'rgba(0, 0, 0, 1)',
        turnNumber: game.turn,
        turnPhaseIndex: game.phase,
        activePlayerOid: game.activePlayer,
    }
}

// What the rules engine says as a window starts or ends
function engineWindow(text: string, kind: LogWindowKind, role: 'start' | 'end'): LogEntry {
    return { ...engine(text), window: { kind, role } }
}

// The mutations closing and opening windows of a normal game ( declare() opens an action )
function endAction(text = 'End action'): LogEntry {
    return entry(text, 'ACTION_endAction')
}

function callReferendum(text = 'Call referendum'): LogEntry {
    return entry(text, 'REFERENDUM_call')
}

function closeReferendum(text = 'Close referendum'): LogEntry {
    return entry(text, 'REFERENDUM_close')
}

function lineEnglish(entries: LogEntry[]): string {
    const last = entries[entries.length - 1]
    if (last.engineText !== undefined) {
        return last.engineText
    }
    const line = groupLineText(entries)
    return 'message' in line ? englishText(line.message) : line.text
}

/**
 * Rows, written as text :
 *   "Turn 2", "Turn 1 back", "Turn 3 · bob" ( whose turn it is )
 *   "Master phase" ( "Master phase *" without its phase change entry, "+" when the bar of the
 *   author goes through )
 *   "Alice: +2 pool" ( the author when the line heads a block, "~" when the changes cancel out )
 */

function rowText(row: TurnRow | PhaseRow | LineRow): string {
    if (row.kind === 'turn') {
        const player = row.activePlayerOid ? ` · ${row.activePlayerOid}` : ''
        return `Turn ${row.turnNumber}${player}${row.isRewind ? ' back' : ''}`
    }
    if (row.kind === 'phase') {
        return `${row.phaseName} phase${row.entry ? '' : ' *'}${row.joinsBlock ? ' +' : ''}`
    }
    const author = row.showAuthor ? `${row.entries[0].authorName}: ` : ''
    const isNeutral = row.entries.length > 1 && groupTotal(row.entries) === 0
    return `${author}${lineEnglish(row.entries)}${isNeutral ? ' ~' : ''}`
}

/**
 * A window is its head line, tagged with its kind ( "[action]", "[action open]" while in progress,
 * "[action cut]" when cut short ), and its items below it, indented one level per window around
 */

function rowTexts(row: LogRow | WindowItem, depth = 0): string[] {
    const indent = '  '.repeat(depth)
    if (row.kind !== 'window') {
        return [`${indent}${rowText(row)}`]
    }
    const state =
        row.open ? ' open'
        : row.end ? ''
        : ' cut'
    const author = row.head.showAuthor ? `${row.head.entries[0].authorName}: ` : ''
    return [
        `${indent}${author}[${row.windowKind}${state}] ${lineEnglish(row.head.entries)}`,
        ...row.items.flatMap(item => rowTexts(item, depth + 1)),
    ]
}

/**
 * Cases
 */

type Case = { name: string; entries: () => LogEntry[]; expected: string[]; cancelled?: number[] }

function reset(turn = 1, phase = UNLOCK): void {
    game.turn = turn
    game.phase = phase
    game.author = 'Alice'
    game.activePlayer = undefined
}

const cases: Case[] = [
    {
        name: 'a turn separator names whose turn it is',
        entries: () => {
            game.activePlayer = 'alice' as PlayerOid
            const first = action('Unlock')
            game.activePlayer = 'bob' as PlayerOid
            return [first, goToTurn(2), action('Unlock')]
        },
        expected: [
            'Turn 1 · alice',
            'Unlock phase *',
            'Alice: Unlock',
            'Turn 2 · bob',
            'Unlock phase *',
            'Alice: Unlock',
        ],
    },
    {
        name: 'the first turn starts in the unlock phase',
        entries: () => [pool(1), pool(1)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: +2 pool on P'],
    },
    {
        name: 'a phase change shows above the lines of its phase',
        entries: () => [pool(1), goToPhase(MASTER), pool(-1)],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: +1 pool on P',
            'Master phase +',
            '-1 pool on P',
        ],
    },
    {
        name: 'a phase without lines is dropped',
        entries: () => [goToPhase(MASTER), goToPhase(MINION), action('Move')],
        expected: ['Turn 1', 'Minion phase', 'Alice: Move'],
    },
    {
        name: 'back to the phase of the lines above : no separator, the group goes on',
        entries: () => [goToPhase(MASTER), pool(1), goToPhase(MINION), goToPhase(MASTER), pool(1)],
        expected: ['Turn 1', 'Master phase', 'Alice: +2 pool on P'],
    },
    {
        name: 'the last phase change shows before any line',
        entries: () => [pool(1), goToPhase(MASTER)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: +1 pool on P', 'Master phase'],
    },
    {
        name: 'a new turn starts in the unlock phase',
        entries: () => [goToPhase(DISCARD), action('Discard'), goToTurn(2), action('Unlock')],
        expected: [
            'Turn 1',
            'Discard phase',
            'Alice: Discard',
            'Turn 2',
            'Unlock phase *',
            'Alice: Unlock',
        ],
    },
    {
        name: 'a turn back starts in the discard phase',
        entries: () => [goToTurn(2), action('Unlock'), goToTurn(1), action('Discard')],
        expected: [
            'Turn 2',
            'Unlock phase *',
            'Alice: Unlock',
            'Turn 1 back',
            'Discard phase *',
            'Alice: Discard',
        ],
    },
    {
        name: 'a log starting mid-game knows its phase',
        entries: () => {
            reset(3, MINION)
            return [action('Bleed')]
        },
        expected: ['Turn 3', 'Minion phase *', 'Alice: Bleed'],
    },
    {
        name: 'a phase change undone after lines : back to the phase above',
        entries: () => {
            const entries = [goToPhase(MASTER), action('Move')]
            const minion = goToPhase(MINION)
            entries.push(minion, pool(1))
            game.phase = MASTER
            entries.push(undo(minion, 'Go back'))
            return entries
        },
        cancelled: [3],
        expected: [
            'Turn 1',
            'Master phase',
            'Alice: Move',
            'Minion phase +',
            '+1 pool on P',
            'Master phase *',
            'Alice: Go back',
        ],
    },
    {
        name: 'chat shows below a phase change',
        entries: () => [goToPhase(MASTER), chat('hi')],
        expected: ['Turn 1', 'Master phase', 'Alice: hi'],
    },
    {
        name: 'an engine line joins the block of its author, in its phase',
        entries: () => [pool(1), engine('Bot1 bleeds'), pool(1)],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: +1 pool on P',
            'Bot1 bleeds',
            '+1 pool on P',
        ],
    },
    {
        name: 'an engine line is in a phase of its own, not chat',
        entries: () => [
            goToPhase(MASTER),
            engine('Bot1 plays Vessel'),
            goToPhase(MINION),
            engine('Bot1 bleeds'),
        ],
        expected: [
            'Turn 1',
            'Master phase',
            'Alice: Bot1 plays Vessel',
            'Minion phase +',
            'Bot1 bleeds',
        ],
    },
    {
        name: 'engine lines are not grouped',
        entries: () => [engine('Bot1 draws'), engine('Bot1 draws')],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Bot1 draws', 'Bot1 draws'],
    },
    {
        name: 'another author breaks the block and the group',
        entries: () => {
            const first = pool(1)
            by('Bob')
            return [first, pool(1)]
        },
        expected: ['Turn 1', 'Unlock phase *', 'Alice: +1 pool on P', 'Bob: +1 pool on P'],
    },
    {
        name: 'a group cancelling out reads ±0',
        entries: () => [pool(2), pool(-2)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: ±0 pool on P ~'],
    },
    {
        name: 'a retro takes from the influences',
        entries: () => [influence(4), influence(-1)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Influence 3 on [CARD]'],
    },
    {
        name: 'a retro beyond the influences reads as a retro',
        entries: () => [influence(1), influence(-2)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Retro 1 on [CARD]'],
    },
    {
        name: 'a retro alone',
        entries: () => [influence(-1)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Retro 1 on [CARD]'],
    },
    {
        name: 'draws in a row',
        entries: () => [drawLibrary(), drawLibrary(), drawLibrary()],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Draw 3 from library'],
    },
    {
        name: 'lock then unlock',
        entries: () => [lock(true), lock(false)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Lock and unlock [CARD] ~'],
    },
    {
        name: 'unlock then lock',
        entries: () => [lock(false), lock(true)],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Unlock and lock [CARD] ~'],
    },
    {
        name: 'an entry saved with its English text only still groups',
        entries: () => {
            const saved = (): LogEntry => ({
                ...pool(1),
                message: undefined,
                text: `${AMOUNT_LOG_PLACEHOLDER} pool`,
            })
            return [saved(), saved()]
        },
        expected: ['Turn 1', 'Unlock phase *', 'Alice: +2 pool'],
    },
    {
        name: 'an undone change and its undo stay apart',
        entries: () => {
            const plus = pool(1)
            return [plus, undo(plus, '', counter('pool', -1, poolMessage(-1)))]
        },
        cancelled: [1],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: +1 pool on P', '-1 pool on P'],
    },
    {
        name: 'a withdrawal and the undo bringing the player back stay apart',
        entries: () => {
            const out = withdraw(true)
            return [out, undo(out, msg('log.backInGame', { player: 'P' }))]
        },
        cancelled: [1],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: P withdraws from the game',
            'P is back in the game',
        ],
    },
    {
        name: 'the time limit and its undo stay apart',
        entries: () => {
            const reached = timeLimit()
            return [reached, undo(reached, msg('log.timeLimit'))]
        },
        cancelled: [1],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Time limit reached', 'Time limit reached'],
    },
    {
        name: 'the undo of a declared action reads as its withdrawal',
        entries: () => {
            const declaration = declare()
            return [declaration, undo(declaration, msg('log.withdrawAction', { action: 'Bleed' }))]
        },
        cancelled: [1],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Eulogio bleeds', 'Withdraw Bleed'],
    },
    {
        name: 'an action is a window from its declaration to its end',
        entries: () => [declare(), action('Stealth 2'), action('Block'), endAction()],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  Stealth 2',
            '  Block',
            '  End action',
        ],
    },
    {
        name: 'an action without its end is in progress',
        entries: () => [declare(), action('Stealth 2')],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  Stealth 2',
        ],
    },
    {
        name: 'a line after the end of an action is a line of the log',
        entries: () => [declare(), endAction(), action('Move')],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  End action',
            'Move',
        ],
    },
    {
        name: 'the undo of an end puts the action back in progress',
        entries: () => {
            const opening = declare()
            const end = endAction()
            return [opening, end, undo(end, 'Undo end')]
        },
        cancelled: [2],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  End action',
            '  Undo end',
        ],
    },
    {
        name: 'the undo of a declaration leaves no window',
        entries: () => {
            const declaration = declare()
            return [declaration, action('Stealth 2'), undo(declaration, 'Withdraw')]
        },
        cancelled: [1],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: Eulogio bleeds', 'Stealth 2', 'Withdraw'],
    },
    {
        name: 'a referendum called in an action is a window of the action',
        entries: () => [
            declare(),
            action('Stealth 2'),
            callReferendum(),
            action('Vote'),
            closeReferendum(),
            action('Move'),
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  Stealth 2',
            '  [referendum] Call referendum',
            '    Vote',
            '    Close referendum',
            'Move',
        ],
    },
    {
        name: 'closing a referendum ends the action that called it',
        entries: () => [declare(), callReferendum(), closeReferendum('Closed'), action('Pay')],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  [referendum] Call referendum',
            '    Closed',
            'Pay',
        ],
    },
    {
        name: 'a referendum without an action is a window of its own',
        entries: () => [callReferendum(), action('Vote'), closeReferendum()],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [referendum] Call referendum',
            '  Vote',
            '  Close referendum',
        ],
    },
    {
        name: 'a referendum call undone leaves the action in progress',
        entries: () => {
            const opening = declare()
            const call = callReferendum()
            return [opening, call, undo(call, 'Undo call'), action('Stealth 2')]
        },
        cancelled: [2],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  Call referendum',
            '  Undo call',
            '  Stealth 2',
        ],
    },
    {
        name: 'a referendum close undone puts the referendum and its action back in progress',
        entries: () => {
            const opening = declare()
            const call = callReferendum()
            const close = closeReferendum()
            return [opening, call, close, undo(close, 'Undo close')]
        },
        cancelled: [3],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  [referendum open] Call referendum',
            '    Close referendum',
            '    Undo close',
        ],
    },
    {
        name: 'chat stays in the log, below the window in progress',
        entries: () => [declare(), chat('hi'), action('Stealth 2')],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  Stealth 2',
            'hi',
        ],
    },
    {
        name: 'counter changes in a window group together',
        entries: () => [declare(), pool(-1), pool(-1), endAction()],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  -2 pool on P',
            '  End action',
        ],
    },
    {
        name: 'counter changes around a window do not group with it',
        entries: () => [pool(-1), declare(), pool(-1), endAction(), pool(-1)],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: -1 pool on P',
            '[action] Eulogio bleeds',
            '  -1 pool on P',
            '  End action',
            '-1 pool on P',
        ],
    },
    {
        name: 'the lines of another author in a window do not break the block of the one after it',
        entries: () => {
            const opening = declare()
            by('Bob')
            const bobs = pool(1)
            by('Alice')
            return [opening, bobs, endAction(), action('Move')]
        },
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Eulogio bleeds',
            '  +1 pool on P',
            '  End action',
            'Move',
        ],
    },
    {
        name: 'a window of another author heads its own block',
        entries: () => {
            const first = action('Move')
            by('Bob')
            return [first, declare(), endAction()]
        },
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: Move',
            'Bob: [action] Eulogio bleeds',
            '  End action',
        ],
    },
    {
        name: 'the entries completing a declaration stay in its line',
        entries: () => {
            const declaration = declare()
            return [declaration, completing(declaration), action('Stealth 2')]
        },
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Eulogio bleeds',
            '  Stealth 2',
        ],
    },
    {
        name: 'the next action cuts a forgotten one short',
        entries: () => [declare(), action('Stealth 2'), declare()],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action cut] Eulogio bleeds',
            '  Stealth 2',
            '[action open] Eulogio bleeds',
        ],
    },
    {
        name: 'a new turn cuts a window in progress short',
        entries: () => [declare(), goToTurn(2), action('Unlock')],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action cut] Eulogio bleeds',
            'Turn 2',
            'Unlock phase *',
            'Alice: Unlock',
        ],
    },
    {
        name: 'an end with nothing to end is an ordinary line',
        entries: () => [endAction(), action('Move')],
        expected: ['Turn 1', 'Unlock phase *', 'Alice: End action', 'Move'],
    },
    {
        name: 'a combat in an action : its lines are apart from the action ones, which go on after it',
        entries: () => [
            engineWindow('Bot1 bleeds Bot2', 'action', 'start'),
            engine('Stealth 2'),
            engineWindow('Combat begins', 'combat', 'start'),
            engine('Strike'),
            engineWindow('Combat ends', 'combat', 'end'),
            engine('Bleed 3'),
            engineWindow('Action ends', 'action', 'end'),
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Bot1 bleeds Bot2',
            '  Stealth 2',
            '  [combat] Combat begins',
            '    Strike',
            '    Combat ends',
            '  Bleed 3',
            '  Action ends',
        ],
    },
    {
        name: 'the end of an action cuts the combat in progress short',
        entries: () => [
            engineWindow('Bot1 bleeds Bot2', 'action', 'start'),
            engineWindow('Combat begins', 'combat', 'start'),
            engine('Strike'),
            engineWindow('Action ends', 'action', 'end'),
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action] Bot1 bleeds Bot2',
            '  [combat cut] Combat begins',
            '    Strike',
            '  Action ends',
        ],
    },
    {
        name: 'a combat without an action is a window of its own',
        entries: () => [
            engineWindow('Combat begins', 'combat', 'start'),
            engine('Strike'),
            engineWindow('Combat ends', 'combat', 'end'),
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [combat] Combat begins',
            '  Strike',
            '  Combat ends',
        ],
    },
    {
        name: 'the lines of an action the engine undid are lines of the log',
        entries: () => [
            { ...engineWindow('Bot1 bleeds Bot2', 'action', 'start'), undoneBy: 1 },
            { ...engine('Stealth 2'), undoneBy: 1 },
            { ...engineWindow('Action ends', 'action', 'end'), undoneBy: 1 },
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: Bot1 bleeds Bot2',
            'Stealth 2',
            'Action ends',
        ],
    },
    {
        name: 'an end the engine undid puts the action back in progress',
        entries: () => [
            engineWindow('Bot1 bleeds Bot2', 'action', 'start'),
            engine('Stealth 2'),
            { ...engineWindow('Action ends', 'action', 'end'), undoneBy: 1 },
        ],
        expected: [
            'Turn 1',
            'Unlock phase *',
            'Alice: [action open] Bot1 bleeds Bot2',
            '  Stealth 2',
            '  Action ends',
        ],
    },
]

/**
 * Run
 */

function print(line: string): void {
    process.stdout.write(`${line}\n`)
}

let failures = 0
for (const testCase of cases) {
    reset()
    game.nextId = 1
    const entries = testCase.entries()
    const cancelled = new Set((testCase.cancelled ?? []).map(id => id as GameMutationId))
    const rows = buildLogRows(entries, cancelled).flatMap(row => rowTexts(row))
    if (JSON.stringify(rows) !== JSON.stringify(testCase.expected)) {
        failures++
        print(`FAIL ${testCase.name}`)
        print(`  expected ${JSON.stringify(testCase.expected)}`)
        print(`  built    ${JSON.stringify(rows)}`)
    }
}

/**
 * Undo groups : how many entries, from the last one up, a single Undo takes back
 */

function declare(): LogEntry {
    return entry('Eulogio bleeds', 'ACTION_declareAction')
}

function completing(declaration: LogEntry, isSilent = true): LogEntry {
    const into = declaration.mutationId ?? (0 as GameMutationId)
    return entry('Play', 'moveCardToRegion', { fold: { into, isSilent } })
}

function undoGroupSize(entries: LogEntry[]): number {
    let size = 1
    for (let i = entries.length - 1; i > 0 && joinsUndoGroup(entries[i - 1], entries[i]); i--) {
        size++
    }
    return size
}

type UndoCase = { name: string; entries: () => LogEntry[]; expected: number }

const undoCases: UndoCase[] = [
    {
        name: 'undo takes back the counter changes of a group',
        entries: () => [action('Unlock'), pool(-1), pool(-1), pool(-1)],
        expected: 3,
    },
    {
        name: 'undo takes back a declaration with its target and its card',
        entries: () => {
            const declaration = declare()
            return [action('Unlock'), declaration, completing(declaration), completing(declaration)]
        },
        expected: 3,
    },
    {
        name: 'undo of the card of an action leaves a payment made after the declaration',
        entries: () => {
            const declaration = declare()
            return [declaration, pool(-1), completing(declaration)]
        },
        expected: 1,
    },
    {
        name: 'undo of the card of an action leaves a usage change logged before it',
        entries: () => {
            const declaration = declare()
            return [declaration, completing(declaration, false), completing(declaration)]
        },
        expected: 1,
    },
]

for (const testCase of undoCases) {
    reset()
    game.nextId = 1
    const size = undoGroupSize(testCase.entries())
    if (size !== testCase.expected) {
        failures++
        print(`FAIL ${testCase.name}`)
        print(`  expected ${testCase.expected} entries undone, got ${size}`)
    }
}

/**
 * Standing details : what a pool change says of the player's standing ( out of the game or back
 * in, the predator's VP ), as the log shows them under the line
 */

function person(oid: string): Player {
    return { oid: oid as PlayerOid } as Player
}

function detailTexts(details: LogDetail[]): string[] {
    return details.map(detail =>
        typeof detail.value === 'string' ? detail.value : englishText(detail.value),
    )
}

type DetailCase = { name: string; details: () => LogDetail[]; expected: string[] }

const detailCases: DetailCase[] = [
    {
        name: 'a player ousted tells the predator VP',
        details: () =>
            standingDetails(person('alice'), {
                isOusted: true,
                predator: person('bob'),
                victoryPoints: 1,
            }),
        expected: ['[PLAYER:alice] is out of the game', '+1 VP for [PLAYER:bob]'],
    },
    {
        name: 'a player back in the game takes the predator VP back',
        details: () =>
            standingDetails(person('alice'), {
                isOusted: false,
                predator: person('bob'),
                victoryPoints: -1,
            }),
        expected: ['[PLAYER:alice] is back in the game', '-1 VP for [PLAYER:bob]'],
    },
    {
        name: 'a player ousted without a predator tells no VP',
        details: () =>
            standingDetails(person('alice'), {
                isOusted: true,
                predator: null,
                victoryPoints: 0,
            }),
        expected: ['[PLAYER:alice] is out of the game'],
    },
    {
        name: 'a pool change that leaves the standing as it was tells nothing',
        details: () => standingDetails(person('alice'), null),
        expected: [],
    },
]

for (const testCase of detailCases) {
    const texts = detailTexts(testCase.details())
    if (JSON.stringify(texts) !== JSON.stringify(testCase.expected)) {
        failures++
        print(`FAIL ${testCase.name}`)
        print(`  expected ${JSON.stringify(testCase.expected)}`)
        print(`  built    ${JSON.stringify(texts)}`)
    }
}

/**
 * Row reuse : a new entry keeps the row objects of the lines it doesn't change
 */

function checkRowReuse(): boolean {
    reset()
    game.nextId = 1
    const entries = [action('Unlock'), pool(-1)]
    const before = buildLogRows(entries, new Set())
    entries.push(pool(-1), action('Discard'))
    const after = reuseLogRows(before, buildLogRows(entries, new Set()))
    // The turn, the phase and the first line are kept ; the pool line got an entry
    return (
        after[0] === before[0] &&
        after[1] === before[1] &&
        after[2] === before[2] &&
        after[3] !== before[3] &&
        after.length === 5
    )
}

const reuseCases = 1
if (!checkRowReuse()) {
    failures++
    print('FAIL row reuse : unchanged rows keep their objects, changed ones are new')
}

/**
 * Engine undo : the lines of the decisions an undo took back stay, undone, and never group with
 * the lines of the same kind that follow
 */

function undoneFlags(store: HistoryStore): string {
    return store.logEntries.map(logged => (logged.undoneBy !== undefined ? 'u' : '-')).join('')
}

function checkEngineUndo(): string | null {
    reset()
    game.nextId = 1
    const decided = (decision?: number): LogEntry => ({ ...pool(1), decision })
    const store = new HistoryStore()
    // Lines of the decisions 0, 1 and 2, then a chat line, which has none
    store.logEntries = [decided(0), decided(1), decided(2), chat('hi')]
    store.undoDecisions(1, 1)
    if (undoneFlags(store) !== '-uu-') {
        return `undo to 1 : ${undoneFlags(store)}`
    }
    // The game goes on from 1, with lines of its own : another undo to 2 leaves them
    store.logEntries.push(decided(1), decided(2))
    store.undoDecisions(2, 2)
    if (undoneFlags(store) !== '-uu-' + '-u') {
        return `undo to 2 : ${undoneFlags(store)}`
    }
    store.undoDecisions(1, 3)
    if (undoneFlags(store) !== '-uu-' + 'uu') {
        return `undo to 1 again : ${undoneFlags(store)}`
    }
    // An undone change and the next one are two lines : they do not add up
    const rows = buildLogRows([{ ...decided(1), undoneBy: 1 }, decided(1)], new Set())
    const lines = rows.filter(row => row.kind === 'line')
    if (lines.length !== 2) {
        return `an undone change grouped with the next one : ${lines.length} line`
    }
    // The tag of the line bringing the table back points at the lines of its undo, not at others
    const wayBack: LogEntry = { ...decided(0), undoes: 1 }
    const link = undoLink(wayBack)
    const [undone, other] = rows.filter(row => row.kind === 'line')
    if (!link || !isLinked(undone, link) || isLinked(other, link)) {
        return 'the undo tag does not point at the lines of its undo'
    }
    if (undoLink(decided(0)) !== null) {
        return 'a line that undoes nothing has an undo tag'
    }
    return null
}

const engineUndoFailure = checkEngineUndo()
const engineUndoCases = 1
if (engineUndoFailure) {
    failures++
    print(`FAIL engine undo : ${engineUndoFailure}`)
}

/**
 * Windows : the entries of a row, its lines, and the reuse of its row
 */

function checkWindowRows(): string | null {
    reset()
    game.nextId = 1
    const stealth = action('Stealth 2')
    const entries = [declare(), stealth, endAction(), action('Move')]
    const before = buildLogRows(entries, new Set())
    const windowRow = before.find((row): row is WindowRow => row.kind === 'window')
    if (!windowRow) {
        return 'no window row'
    }
    if (windowLineCount(windowRow) !== 3 || rowEntries(windowRow).length !== 3) {
        return `the window holds ${windowLineCount(windowRow)} lines`
    }
    // The tag of an undo of a line of the window points at the row of the window
    const link = undoLink(undo(stealth, 'Undo'))
    if (!link || !isLinked(windowRow, link)) {
        return 'the undo tag does not point at the row of the window'
    }
    // A line coming after the window keeps its row
    entries.push(action('Later'))
    const after = reuseLogRows(before, buildLogRows(entries, new Set()))
    if (after[2] !== before[2] || after.length !== 5) {
        return 'a line after the window changed its row'
    }
    // A line coming in a window in progress changes its row
    const inProgress = [declare(), action('Stealth 2')]
    const rowsBefore = buildLogRows(inProgress, new Set())
    inProgress.push(action('Block'))
    const rowsAfter = reuseLogRows(rowsBefore, buildLogRows(inProgress, new Set()))
    if (rowsAfter[2] === rowsBefore[2]) {
        return 'a line in a window in progress kept its row'
    }
    return null
}

const windowRowsFailure = checkWindowRows()
const windowRowsCases = 1
if (windowRowsFailure) {
    failures++
    print(`FAIL windows : ${windowRowsFailure}`)
}

const total =
    cases.length +
    undoCases.length +
    detailCases.length +
    reuseCases +
    engineUndoCases +
    windowRowsCases
print(`${total - failures} / ${total} cases pass`)
process.exit(failures > 0 ? 1 : 0)
