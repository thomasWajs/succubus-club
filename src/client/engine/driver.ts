import { EngineHost, EngineTaken } from '@/client/engine/host.ts'
import { Projection } from '@/client/engine/projection/projection.ts'
import { engineWindowMessage } from '@/client/engine/labels.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineAnswer, EngineOut } from '@/client/engine/types.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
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
        if (out.type != 'decided' && out.actionEnded) {
            useEngineStore().played = []
        }
        if (out.type == 'decision' || out.type == 'decided') {
            current.projection.setImpulse(out.seat)
        }
    })
}

// A step of the user's : the table after it, then what it tells
function decided(current: EngineSession, out: EngineOut) {
    if (out.type == 'decided') {
        project(current, out)
    }
    narrate(current, out)
}

// What the server sent back for an answer : the user's own step is played at once, anything else
// ( a decision sent again, the end ) is given back to the loop
function answered(current: EngineSession, out: EngineOut): EngineOut | null {
    if (out.type == 'decided') {
        decided(current, out)
        return null
    }
    return out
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

// A step replayed ( see EngineOut ) only rebuilds the table, its log and the cards played : nothing
// pinged, no look shown again
function narrate(current: EngineSession, out: EngineOut) {
    const replayed = out.type != 'decision' && !!out.replayed
    if (!replayed) {
        tell(out)
    }
    if (out.type != 'decided') {
        return
    }
    const player = current.projection.player(out.seat)
    const text = out.choice.text ?? ''
    if (out.choice.kind == 'play' && out.duringAction) {
        useEngineStore().played.push({
            decision: out.decision,
            player: player.name,
            text,
            option: out.choice,
        })
    }
    // The events are this step's own : an action it ended leaves with the card it played
    if (out.actionEnded) {
        useEngineStore().played = []
    }
    const cards = engineOptionCards(out.choice)
    if (!replayed && cards.length > 0 && out.choice.kind != 'pass') {
        useGameBusStore().pingCard(cards[0].oid)
    }
}

// How long the replay runs before the page gets a frame ( the loading screen's animation )
const REPLAY_SLICE = 25

// The game started, the table set to where it was joined, which every step after it is logged from
export function engineBegin(host: EngineHost, projection: Projection) {
    useEngineStore().looked = null
    engineStartSession(host, projection)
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
            project(current, out)
            narrate(current, out)
        }
    } finally {
        // Not for a game left meanwhile : the next one sets its own table
        if (engineSession() === current) {
            useCoreStore().gameStateIsReady = true
        }
    }
}

// The game played, from the table engineBegin set and the steps replayed, once the game screen shows
export async function runEngine() {
    const engine = useEngineStore()
    const current = engineSession()
    if (!current) {
        return
    }
    const { host, projection } = current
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
            project(current, out)
            if (out.type != 'decided') {
                tell(out)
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
                engine.status = msg('engine.state.turn', {
                    player: projection.player(out.seat).name,
                    window: engineWindowMessage(out.window),
                })
                narrate(current, out)
                showSearch(current)
                await sleep(out.choice.kind == 'pass' ? BOT_PASS_PAUSE : BOT_DECISION_PAUSE)
                continue
            }

            engine.status = null
            engine.staging = null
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
                engine.tellNotice(
                    msg('engine.notices.passed', { window: engineWindowMessage(out.window) }),
                )
            }
            const answer = await new Promise<EngineAnswer>(resolve => {
                current.answer = resolve
                if (again) {
                    resolve({ index: again.index })
                }
                if (deferred && deferred.window == out.window) {
                    engineGesture(deferred.gameMutation)
                }
            })
            current.answer = null
            engine.pending = null
            engine.staging = null
            if (engineSession() !== current) {
                return
            }
            if ('amounts' in answer) {
                for (const step of await host.allocate(out.decision, answer.amounts)) {
                    decided(current, step)
                }
                continue
            }
            if ('favor' in answer) {
                met = answered(current, await host.voteAll(out.decision, answer.favor))
                continue
            }
            if ('undo' in answer) {
                await host.undo()
                continue
            }
            met = answered(current, await host.answer(out.decision, answer.index, answer.card))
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
