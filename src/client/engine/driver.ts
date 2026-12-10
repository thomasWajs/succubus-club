import { EngineTaken } from '@/client/engine/host/errors.ts'
import { EngineHost } from '@/client/engine/host/host.ts'
import { Projection } from '@/client/engine/projection/projection.ts'
import { engineWindowMessage } from '@/client/engine/labels.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineAnswer, EnginePosition, EngineOut } from '@/client/engine/types.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { useCoreStore } from '@/client/store/core.ts'
import * as logging from '@/client/logging.ts'
import { engineDeclinesBlock, engineSearchedRegions } from '@/client/engine/interaction.ts'
import { learnCardNames } from '@/client/engine/cardNames.ts'
import { engineGesture } from '@/client/engine/dispatch.ts'
import {
    type EngineSession,
    engineOptionCards,
    engineSession,
    engineStartSession,
    engineWhileProjecting,
} from '@/client/engine/session.ts'

const BOT_DECISION_PAUSE = 500
const BOT_PASS_PAUSE = 120

function showSearch(current: EngineSession) {
    const panel = useGameBusStore().wieldCardStack
    const searched = engineSearchedRegions.value.filter(
        region => !region.is.hand && !region.is.play,
    )
    if (searched.length > 0) {
        if (!searched.some(region => region.oid == current.searchOpened)) {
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
        useEngineStore().inCombat = !!out.view.combat
        if (out.type == 'decision' || out.type == 'decided') {
            current.projection.setImpulse(out.seat)
        }
    })
}

// A step taken in : the table after it, then what it tells. What it logs goes with its decision
// ( a step with none goes with the last one ), so that an undo can take it back
function consume(current: EngineSession, out: EngineOut) {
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
// plays a card from the hand ), anything else ( a decision sent again, the end ) is given back to
// the loop
function answered(current: EngineSession, out: EngineOut): EngineOut | null {
    if (out.type == 'decided') {
        if (playsFromHand(out) && !current.held) {
            current.held = out
        } else {
            consume(current, out)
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

function tell(out: EngineOut) {
    const engine = useEngineStore()
    for (const event of out.events) {
        if (event.kind == 'looked') {
            engine.looked = {
                seat: event.seat,
                zone: event.zone ?? null,
                own: event.seat == out.view.viewer,
                cards: event.cards.flatMap(card => (card.id != null ? [card.id] : [])),
            }
        }
    }
}

// The cards played during the action under way, as the central box tells them : the one this step
// plays is added, then all go with the action it ended ( its events are this step's own )
function keepPlayed(current: EngineSession, out: EngineOut) {
    const engine = useEngineStore()
    if (out.type == 'decided' && out.choice.kind == 'play' && out.duringAction) {
        engine.played.push({
            decision: out.decision,
            player: current.projection.player(out.seat).name,
            text: out.choice.text ?? '',
            option: out.choice,
        })
    }
    if (out.actionEnded) {
        engine.played = []
    }
}

// A step replayed ( see EngineOut ) only rebuilds the table, its log and the cards played : nothing
// pinged, no look shown again
function narrate(current: EngineSession, out: EngineOut) {
    const replayed = out.type != 'decision' && !!out.replayed
    if (!replayed) {
        tell(out)
    }
    keepPlayed(current, out)
    if (out.type == 'decided' && !replayed && out.choice.kind != 'pass') {
        const [card] = engineOptionCards(out.choice)
        if (card) {
            useGameBusStore().pingCard(card.oid)
        }
    }
}

// How long the replay runs before the page gets a frame ( the loading screen's animation )
const REPLAY_SLICE = 25

// The game started, the table set to where it was joined, which every step after it is logged from.
// `restore` : where the cards in play were, for a game taken back
export function engineBegin(
    host: EngineHost,
    projection: Projection,
    restore: EnginePosition[] | null = null,
) {
    useEngineStore().looked = null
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
        // The replay places the cards by the layout : the user's own arrangement comes back after it
        if (current.restore) {
            current.projection.restorePositions(current.restore)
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
    // The cards played by decisions an undo took back
    engine.played = engine.played.filter(p => p.decision < out.decision)
    engine.pending = {
        decision: out.decision,
        seat: out.seat,
        window: out.window,
        options: out.options,
        prompt: out.prompt,
        undo: out.undo,
        allocation: out.allocation,
        votes: out.votes,
        combat: projection.combat(out.view, out.seat),
        decline: out.options.some(engineDeclinesBlock),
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
    try {
        return await new Promise<EngineAnswer>((resolve, reject) => {
            current.answer = resolve
            current.cancel = () => reject(new Error('The game was left'))
            if (again) {
                resolve({ index: again.index })
            }
            if (deferred && deferred.window == out.window) {
                engineGesture(deferred.gameMutation)
            }
        })
    } finally {
        current.answer = null
        current.cancel = null
        // Not for a game left meanwhile : the store is the next one's
        if (engineSession() === current) {
            engine.pending = null
            engine.staging = null
        }
    }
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
            consume(current, step)
        }
        return null
    }
    if ('favor' in answer) {
        return answered(current, await host.voteAll(out.decision, answer.favor))
    }
    if ('undo' in answer) {
        // What was logged from the decision the game went back to is undone
        const to = await host.undo()
        if (to !== undefined) {
            current.undos++
            useHistoryStore().undoDecisions(to, current.undos)
            current.decision = to - 1
            current.undoes = current.undos
        }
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
            const held = releaseHeld(current)
            // A step of a bot playing a card is held too, until the next
            if (playsFromHand(out)) {
                current.held = out
                if (held && held.seat != held.view.viewer) {
                    await settle(current, held, BOT_DECISION_PAUSE)
                }
                continue
            }
            consume(current, out)
            if (held && held.seat != held.view.viewer) {
                await settle(current, held, BOT_DECISION_PAUSE)
            }

            // The run before a decision : the table moves, the decision follows
            if (out.type == 'ran') {
                continue
            }

            if (out.type == 'over') {
                engine.result = out.vps
                engine.status = msg('engine.gameOver')
                return
            }

            if (out.type == 'decided') {
                await settle(
                    current,
                    out,
                    out.choice.kind == 'pass' ? BOT_PASS_PAUSE : BOT_DECISION_PAUSE,
                )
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
        engine.rejoining = false
        if (error instanceof EngineTaken) {
            engine.status = error.descriptor
            return
        }
        engine.status = msg('engine.state.stopped', {
            reason:
                error instanceof I18NMessageError ? error.descriptor
                : error instanceof Error ? error.message
                : String(error),
        })
        logging.captureException(error)
    }
}
