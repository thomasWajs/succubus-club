import { EngineTaken } from '@/client/engine/host/errors.ts'
import { EngineHost } from '@/client/engine/host/host.ts'
import { samePrompting } from '@/client/engine/prompting.ts'
import { Projection } from '@/client/engine/projection/projection.ts'
import { engineCombatStepName, engineWindowMessage } from '@/client/engine/labels.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { type EngineBotSpeed, useEngineSettingsStore } from '@/client/store/engineSettings.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import type { EngineAnswer, EngineLayout, EngineOut } from '@/client/engine/types.ts'
import type { CombatView, Event, Strike, TableView } from '@/client/engine/api.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { useCoreStore } from '@/client/store/core.ts'
import * as logging from '@/client/logging.ts'
import { engineDeclinesBlock, engineSearchedRegions } from '@/client/engine/interaction.ts'
import { learnCardNames } from '@/client/engine/cardNames.ts'
import { engineGesture } from '@/client/engine/dispatch.ts'
import {
    type EngineSession,
    engineSession,
    engineSetAsidePaths,
    engineStartSession,
    engineWhileProjecting,
} from '@/client/engine/session.ts'

// How long the game rests on a step of a bot's, by the speed the user chose : a decision, or a pass
// ( which is nothing to look at )
const BOT_PAUSES: Record<EngineBotSpeed, { decision: number; pass: number }> = {
    instant: { decision: 0, pass: 0 },
    fast: { decision: 150, pass: 40 },
    moderate: { decision: 500, pass: 120 },
    slow: { decision: 1100, pass: 300 },
}

function botPause(kind: 'decision' | 'pass'): number {
    return BOT_PAUSES[useEngineSettingsStore().speed][kind]
}

function showSearch(current: EngineSession) {
    const panel = useGameBusStore().wieldCardStack
    const searched = engineSearchedRegions.value.filter(
        region => !region.is.hand && !region.is.play,
    )
    if (searched.length > 0) {
        if (!searched.some(region => region.oid == current.searchOpened)) {
            // The window is the search's now, not the cards looked at's
            useEngineStore().looked = null
            panel.show = true
            panel.cardRegion = searched[0]
            current.searchOpened = searched[0].oid
        }
    } else if (current.searchOpened) {
        if (panel.show && panel.cardRegion?.oid == current.searchOpened) {
            panel.show = false
        }
        current.searchOpened = null
    }
}

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms))
}

function project(current: EngineSession, out: EngineOut) {
    current.view = out.view
    engineWhileProjecting(() => {
        // Before the view, which has the half points already
        if (out.type == 'over' && out.reason.type == 'time_limit') {
            current.projection.reachTimeLimit()
        }
        current.projection.apply(
            out.view,
            out.events,
            out.type == 'decided' ? out.choice : undefined,
        )
        learnCardNames()
        const engine = useEngineStore()
        engine.inCombat = !!out.view.combat
        const { viewer } = out.view
        engine.setCombat(viewer == null ? null : current.projection.combat(out.view, viewer))
        if (out.type == 'decision' || out.type == 'decided') {
            current.projection.setImpulse(out.seat)
        }
    })
}

// A step taken in : the table after it, then what it tells. What it logs goes with its decision
// ( a step with none goes with the last one ), so that an undo can take it back
function consume(current: EngineSession, out: EngineOut) {
    rememberEndedScene(current, out)
    const history = useHistoryStore()
    if (out.type == 'decided') {
        current.decision = out.decision
        current.undoes = null
    }
    history.decision = current.decision ?? undefined
    history.undoes = current.undoes ?? undefined
    try {
        project(current, out)
        narrate(current, out)
    } finally {
        history.decision = undefined
        history.undoes = undefined
    }
}

type EngineDecidedStep = Extract<EngineOut, { type: 'decided' }>

// A step that plays a card from the hand. The card goes to limbo first, then the step after says
// where it ends : in play ( a location, an action ), or the ash heap at once ( a master, a combat
// card, a reaction ). So that a card discarded as it is played is never shown in play, such a
// step is held until the next one comes, and both are taken in together
function playsFromHand(out: EngineOut): boolean {
    return (
        out.type == 'decided' &&
        !out.replayed &&
        out.events.some(
            event =>
                event.kind == 'card_moves' && event.from.zone == 'hand' && event.to.zone == 'limbo',
        )
    )
}

// The step held is taken in, now that the one after it is known
function releaseHeld(current: EngineSession): EngineDecidedStep | null {
    const held = current.held
    current.held = null
    if (held?.type == 'decided') {
        consume(current, held)
        return held
    }
    return null
}

// What the server sent back for an answer : the user's own step is taken in at once ( held, if it
// plays a card from the hand ; with the wait after it, if it ends an action ), anything else ( a
// decision sent again, the end ) is given back to the loop
async function answered(current: EngineSession, out: EngineOut): Promise<EngineOut | null> {
    if (out.type == 'decided') {
        if (playsFromHand(out) && !current.held) {
            current.held = out
        } else {
            await takeIn(current, out)
        }
        return null
    }
    return out
}

// The turn told, then a pause to let the user see what a bot did
async function settle(current: EngineSession, out: EngineDecidedStep, pause: number) {
    useEngineStore().status = msg('engine.state.turn', {
        player: current.projection.player(out.seat).name,
        window: engineWindowMessage(out.window),
    })
    showSearch(current)
    await sleep(pause)
}

// What the central box tells of a scene : the box that holds the table's attention, as
// EngineCentral picks it ( a referendum, a combat, else the action )
type EngineScene = 'referendum' | 'combat' | 'action'

function sceneShown(): EngineScene | null {
    const gameState = useGameStateStore()
    return (
        gameState.referendum ? 'referendum'
        : useEngineStore().inCombat ? 'combat'
        : gameState.action ? 'action'
        : null
    )
}

// Whether the step ends the action ( or the referendum, when no action is under way ) the table
// shows : not when the scene goes on
function endsScene(before: TableView, view: TableView): boolean {
    if (before.action) {
        return !view.action
    }
    return !!before.referendum && !view.referendum
}

// Whether the game waits for the user before this step : it ends an action ( the user's own as well
// as a bot's ), and the user asked a pause after the actions. Not for the table an undo went back
// to ( the run and the decision that follow it ) : the scene it leaves did not end, it was undone
function holdsScene(current: EngineSession, out: EngineOut): boolean {
    if (
        out.type == 'over' ||
        !current.view ||
        (current.undoes !== null && out.type != 'decided') ||
        !useEngineSettingsStore().pauseAfterActions
    ) {
        return false
    }
    return endsScene(current.view, out.view)
}

interface DeclaredStrike {
    minion: number
    strike: Strike
}

// The strikes an event tells declared. A strike declared as the combat ends ( a combat ends ) is
// told only by the strikes of the pair that resolves, the combat being gone as the step is told
function declaredStrikes(event: Event): DeclaredStrike[] {
    if (event.kind == 'strike_declared') {
        return event.strike ? [{ minion: event.minion, strike: event.strike }] : []
    }
    if (event.kind == 'strikes') {
        return event.sides.flatMap(side =>
            side.strike ? [{ minion: side.minion, strike: side.strike }] : [],
        )
    }
    return []
}

// The combat with the strikes declared since its state was told
function withDeclaredStrikes(combat: CombatView, declared: DeclaredStrike[]): CombatView {
    let sides = combat.sides
    for (const { minion, strike } of declared) {
        sides = sides.map(side =>
            side.minion == minion ? { ...side, strike }
            : side.second == minion ? { ...side, second_strike: strike }
            : side,
        )
    }
    return { ...combat, sides }
}

// The scene about to end, as it stood at its end : the last state the step tells of it ( the
// strikes chosen, the votes cast ), else the one of the table before. The table after the step,
// with that scene in it : what the box shows while the game waits ( null when none is left to show )
function sceneAtEnd(current: EngineSession, out: EngineOut): TableView | null {
    const before = current.view
    const last = [...out.events].reverse()
    const view = out.view
    switch (sceneShown()) {
        case 'referendum': {
            const told = last.find(event => event.kind == 'referendum_state')
            const referendum =
                told?.kind == 'referendum_state' ? told.referendum : before?.referendum
            return referendum ? { ...view, referendum } : null
        }
        case 'combat': {
            // The strikes declared after the last state of the combat the step tells : those of
            // a combat that ends in the step have no state after them
            let told: CombatView | null | undefined = before?.combat
            let declared: DeclaredStrike[] = []
            for (const event of out.events) {
                if (event.kind == 'combat_state') {
                    told = event.combat
                    declared = []
                } else {
                    declared.push(...declaredStrikes(event))
                }
            }
            return told ? { ...view, combat: withDeclaredStrikes(told, declared) } : null
        }
        case 'action': {
            // An action that was a combat or a referendum is seen as such : its last one stays up
            const ended = current.endedScene
            if (ended) {
                return { ...view, combat: ended.combat, referendum: ended.referendum }
            }
            const told = last.find(event => event.kind == 'action_state')
            const action = told?.kind == 'action_state' ? told.action : before?.action
            return action ? { ...view, action } : null
        }
        default:
            return null
    }
}

// A combat or a referendum that ends while its action goes on is kept, until that action ends
function rememberEndedScene(current: EngineSession, out: EngineOut) {
    if (!out.view.action) {
        current.endedScene = null
        return
    }
    const shown = sceneShown()
    if (
        (shown == 'combat' && !out.view.combat) ||
        (shown == 'referendum' && !out.view.referendum)
    ) {
        current.endedScene = sceneAtEnd(current, out)
    }
}

// A step taken in, then the wait that follows it when it ends a scene the user asked a pause after.
// True when the user went back from that wait ( see holdScene )
async function takeIn(current: EngineSession, out: EngineOut): Promise<boolean> {
    const holds = holdsScene(current, out)
    const kept = holds ? sceneAtEnd(current, out) : null
    consume(current, out)
    return holds ? holdScene(current, out, kept) : false
}

// The box of a scene put on the table, as `view` has it : the scene kept up after its end, then
// the table's own when the game goes on
function showScene(current: EngineSession, view: TableView) {
    engineWhileProjecting(() => {
        current.projection.showScene(view)
        const engine = useEngineStore()
        engine.inCombat = !!view.combat
        engine.setCombat(view.viewer == null ? null : current.projection.combat(view, view.viewer))
    })
}

// The wait itself, once the step that ended the scene is taken in ( the table and the log tell
// what it did ) : the box stays up as the scene ended, until the user goes on. Awaited only when
// there is one, so that no step waits a tick it does not need to. The user may go back from the wait
// instead of on : the decision they took before the next one is undone, and the answer is true
async function holdScene(
    current: EngineSession,
    out: EngineOut,
    kept: TableView | null,
): Promise<boolean> {
    const engine = useEngineStore()
    if (kept) {
        showScene(current, kept)
    }
    engine.holding = true
    engine.holdUndo = out.type == 'decision' ? out.undo : current.host.queuedUndo()
    try {
        await new Promise<void>((resolve, reject) => {
            current.release = resolve
            current.cancel = () => reject(new Error('The game was left'))
        })
    } finally {
        current.release = null
        current.cancel = null
        // Not for a game left meanwhile : the store is the next one's
        if (engineSession() === current) {
            engine.holding = false
            engine.holdUndo = false
            if (kept) {
                showScene(current, out.view)
                // The impulse the step gave ( see project ), which the scene kept up had not
                if (out.type == 'decision' || out.type == 'decided') {
                    current.projection.setImpulse(out.seat)
                }
            }
        }
    }
    if (!current.undoAsked) {
        return false
    }
    current.undoAsked = false
    await undoDecision(current)
    return true
}

function tell(current: EngineSession, out: EngineOut) {
    const engine = useEngineStore()
    for (const event of out.events) {
        if (event.kind == 'looked') {
            engine.looked = {
                seat: event.seat,
                name: current.projection.player(event.seat).name,
                zone: event.zone ?? null,
                own: event.seat == out.view.viewer,
                cards: event.cards.flatMap(card => (card.id != null ? [card.id] : [])),
            }
            // The cards looked at take the window of the library searched, which has no region here
            const panel = useGameBusStore().wieldCardStack
            panel.cardRegion = null
            panel.show = true
        }
    }
}

// A step replayed ( see EngineOut ) only rebuilds the table and its log : no look shown again
function narrate(current: EngineSession, out: EngineOut) {
    const replayed = out.type != 'decision' && !!out.replayed
    if (!replayed) {
        tell(current, out)
    }
}

// How long the replay runs before the page gets a frame ( the loading screen's animation )
const REPLAY_SLICE = 25

// The game started, the table set to where it was joined, which every step after it is logged from.
// `restore` : what the user had arranged, for a game taken back
export function engineBegin(
    host: EngineHost,
    projection: Projection,
    restore: EngineLayout | null = null,
) {
    const panel = useGameBusStore().wieldCardStack
    // The window of the cards looked at has no region : nothing else holds it open
    if (!panel.cardRegion) {
        panel.show = false
    }
    engineStartSession(host, projection, restore)
    const joined = host.joinedView
    engineWhileProjecting(() => {
        if (joined) {
            projection.begin(joined)
        }
        learnCardNames()
    })
}

/**
 * The steps a page refresh replays ( host.replayed ), once all are told, then the table shown
 * ( gameStateIsReady ). The game screen shows its loading screen meanwhile : nothing of the table
 * is drawn, so nothing animates, and the replay gives the page a frame now and then
 */
async function replay(current: EngineSession) {
    try {
        const replayed = await current.host.replayed()
        let slice = performance.now()
        for (const out of replayed) {
            if (performance.now() - slice > REPLAY_SLICE) {
                await sleep(0)
                if (engineSession() !== current) {
                    return
                }
                slice = performance.now()
            }
            consume(current, out)
        }
        // The replay places the cards by the layout and orders the hand as the engine has it : the
        // user's own arrangement comes back after it
        if (current.restore) {
            current.projection.restoreLayout(current.restore)
            current.restore = null
        }
    } finally {
        // Not for a game left meanwhile : the next one sets its own table
        if (engineSession() === current) {
            useCoreStore().gameStateIsReady = true
        }
    }
}

type EngineDecisionOut = Extract<EngineOut, { type: 'decision' }>

// A decision put to the user, until the answer : it comes by the session, from the interface ( or
// from a repeat or a gesture deferred to this decision )
async function ask(current: EngineSession, out: EngineDecisionOut): Promise<EngineAnswer> {
    const engine = useEngineStore()
    const { projection } = current
    projection.cancelPreviews()
    engine.status = null
    engine.staging = null
    engine.reasking = false
    const { options, paths } = engineSetAsidePaths(out.options)
    engine.pending = {
        decision: out.decision,
        seat: out.seat,
        window: out.window,
        options,
        paths,
        prompt: out.prompt,
        undo: out.undo,
        allocation: out.allocation,
        votes: out.votes,
        combat: projection.combat(out.view, out.seat),
        decline: out.options.some(engineDeclinesBlock),
    }
    if (engineCombatStepName(out.window)) {
        engine.combatWindow = out.window
    }
    showSearch(current)
    const repeat = current.repeat
    const again =
        repeat ?
            out.options.find(
                o => o.kind == repeat.kind && projection.roles(o).card?.oid == repeat.card,
            )
        :   undefined
    current.repeat =
        repeat && again && repeat.left > 1 ? { ...repeat, left: repeat.left - 1 } : null
    const deferred = current.deferred
    current.deferred = null
    if (deferred && deferred.window != out.window) {
        engine.tellNotice(msg('engine.notices.passed', { window: engineWindowMessage(out.window) }))
    }
    let given: EngineAnswer | undefined
    try {
        given = await new Promise<EngineAnswer>((resolve, reject) => {
            current.answer = resolve
            current.cancel = () => reject(new Error('The game was left'))
            if (again) {
                resolve({ index: again.index })
            }
            if (deferred && deferred.window == out.window) {
                engineGesture(deferred.gameMutation)
            }
        })
        return given
    } finally {
        current.answer = null
        current.cancel = null
        // Not for a game left meanwhile : the store is the next one's
        if (engineSession() === current) {
            // A change of settings moves nothing on the table : the decision is only asked again
            engine.reasking = !!given && 'settings' in given
            engine.pending = null
            engine.staging = null
        }
    }
}

// Whether the engine prompts the user otherwise than their settings say
function promptingChanged(current: EngineSession): boolean {
    return !samePrompting(current.prompting, useEngineSettingsStore().prompting)
}

// The user's prompt mode and passed windows told to the engine, with a decision of theirs pending :
// it is sent again under them, with the options it now shows, or passed by itself when none is
// left. What follows is met as after an answer
async function applyPrompting(current: EngineSession): Promise<EngineOut | null> {
    const prompting = useEngineSettingsStore().prompting
    current.prompting = prompting
    return answered(current, await current.host.setPrompting(prompting))
}

// The user's last decision taken back, with the bots' since. What was logged from the decision the
// game went back to is undone
async function undoDecision(current: EngineSession) {
    const to = await current.host.undo()
    if (to !== undefined) {
        current.undos++
        useHistoryStore().undoDecisions(to, current.undos)
        current.decision = to - 1
        current.undoes = current.undos
    }
    // A step held for the card it plays is void with the rest
    current.held = null
}

// An answer sent to the server, with what it was met with that is not the user's own step ( see
// answered ), if anything
async function send(
    current: EngineSession,
    out: EngineDecisionOut,
    answer: EngineAnswer,
): Promise<EngineOut | null> {
    const { host } = current
    if ('amounts' in answer) {
        for (const step of await host.allocate(out.decision, answer.amounts)) {
            // The steps left are void if the user went back
            if (await takeIn(current, step)) {
                break
            }
        }
        return null
    }
    if ('favor' in answer) {
        return answered(current, await host.voteAll(out.decision, answer.favor))
    }
    if ('settings' in answer) {
        return applyPrompting(current)
    }
    if ('undo' in answer) {
        await undoDecision(current)
        return null
    }
    return answered(current, await host.answer(out.decision, answer.index, answer.card))
}

// The game played, from the table engineBegin set and the steps replayed, once the game screen shows
export async function runEngine() {
    const engine = useEngineStore()
    const current = engineSession()
    if (!current) {
        return
    }
    const { host } = current
    engine.rejoining = false
    host.onConnection = lost => {
        if (engineSession() === current) {
            engine.rejoining = lost
        }
    }
    // The decision that comes next may arrive while the game waits : what the user can go back to
    host.onDecision = undo => {
        if (engineSession() === current && engine.holding) {
            engine.holdUndo = undo
        }
    }

    // What an answer was met with when it is not the user's own step ( a decision, the end ) :
    // taken up by the loop as any other, never dropped
    let met: EngineOut | null = null

    try {
        await replay(current)
        while (engineSession() === current) {
            const out = met ?? (await host.advance())
            met = null
            if (engineSession() !== current) {
                return
            }
            // Anything but the decision asked again : the game goes on from there
            if (out.type != 'decision') {
                engine.reasking = false
            }
            const held = releaseHeld(current)
            // A step of a bot playing a card is held too, until the next
            if (playsFromHand(out)) {
                current.held = out
                if (held && held.seat != held.view.viewer) {
                    await settle(current, held, botPause('decision'))
                }
                continue
            }
            // Told before the step is taken in : the scene it ends is still the one shown
            const holds = holdsScene(current, out)
            const kept = holds ? sceneAtEnd(current, out) : null
            consume(current, out)
            if (held && held.seat != held.view.viewer) {
                await settle(current, held, botPause('decision'))
            }
            if (holds) {
                const undone = await holdScene(current, out, kept)
                if (engineSession() !== current) {
                    return
                }
                // Back to the decision before : what comes next is the table as it was
                if (undone) {
                    continue
                }
            }

            // The run before a decision : the table moves, the decision follows
            if (out.type == 'ran') {
                continue
            }

            if (out.type == 'over') {
                if (out.reason.type == 'idle_timeout') {
                    // Not the end : the game is paused, and the seat takes it back. The table as the
                    // user arranged it is kept for that
                    current.host.rememberLayout(current.projection.layout())
                    engine.paused = true
                    engine.failure = msg('engine.state.paused')
                    return
                }
                engine.result = out.vps
                engine.status = msg('engine.gameOver')
                return
            }

            if (out.type == 'decided') {
                await settle(
                    current,
                    out,
                    botPause(out.choice.kind == 'pass' ? 'pass' : 'decision'),
                )
                continue
            }

            // A setting changed since the engine asked : asked again under it, before the user sees it
            if (promptingChanged(current)) {
                met = await applyPrompting(current)
                continue
            }

            const answer = await ask(current, out)
            if (engineSession() !== current) {
                return
            }
            met = await send(current, out, answer)
        }
    } catch (error) {
        if (engineSession() !== current) {
            return
        }
        engine.pending = null
        engine.reasking = false
        engine.rejoining = false
        if (error instanceof EngineTaken) {
            engine.failure = error.descriptor
            return
        }
        engine.failure = msg('engine.state.stopped', {
            reason:
                error instanceof I18NMessageError ? error.descriptor
                : error instanceof Error ? error.message
                : String(error),
        })
        logging.captureException(error)
    }
}
