import { EngineHost, EngineTaken } from '@/client/engine/host.ts'
import { Projection } from '@/client/engine/projection.ts'
import type { OptionView, TableView, Target, Window, ZoneRef } from '@/client/engine/api.ts'
import { Player } from '@/shared/model/Player.ts'
import { engineStrikeName, engineWindowMessage } from '@/client/engine/labels.ts'
import { t } from '@/client/i18n/index.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineCombat, EngineOut, EngineRoles } from '@/client/engine/types.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { Card, LibraryCard } from '@/shared/model/Card.ts'
import { LibraryCardType } from '@/shared/const/model.ts'
import * as logging from '@/client/logging.ts'
import { AnyGameMutation } from '@/shared/state/gameMutations.ts'
import { Invalid, VALID, Validity } from '@/shared/types/state.ts'
import { isTableMove, matchGesture, onCardLabel } from '@/client/engine/gestures.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import {
    engineDeclinesBlock,
    engineNarrowStaging,
    engineSearchedRegions,
} from '@/client/engine/interaction.ts'
import { forgetCardNames, learnCardNames } from '@/client/engine/cardNames.ts'

const BOT_DECISION_PAUSE = 500
const BOT_PASS_PAUSE = 120

type Answer =
    | { index: number; card?: number }
    | { undo: true }
    | { amounts: number[] }
    | { favor: boolean }

type Running = {
    host: EngineHost
    projection: Projection
    answer: ((answer: Answer) => void) | null
    repeat: { kind: string; card: string | undefined; left: number } | null
    deferred: { gameMutation: AnyGameMutation; window: Window } | null
    searchOpened: string | null
}

const AUTO_PASSES: {
    from: Window
    to: Window
    moves: (gameMutation: AnyGameMutation) => boolean
}[] = [
    {
        from: 'unlock_abilities',
        to: 'master_phase',
        moves: gameMutation => fromHand(gameMutation)?.type == LibraryCardType.Master,
    },
    {
        from: 'influence_transfers',
        to: 'discard_phase',
        moves: gameMutation => {
            const card = fromHand(gameMutation)
            return (
                !!card &&
                (card.type == LibraryCardType.Event ||
                    gameMutation.name == 'discard' ||
                    !!(gameMutation.params as { toCardRegion?: AnyCardRegion }).toCardRegion?.is
                        .ashHeap)
            )
        },
    },
]

function fromHand(gameMutation: AnyGameMutation): LibraryCard | undefined {
    const card = gameMutation.card
    return (
            card instanceof LibraryCard &&
                card.region.is.hand &&
                ['moveCardToRegion', 'playFaceDown', 'discard'].includes(gameMutation.name)
        ) ?
            card
        :   undefined
}

let running: Running | null = null
let projecting = false

// A move of the user in an engine game which is a decision, not a free move on the table : the
// projection of the engine's own answers is applied as is
export function isEngineGesture(gameMutation: AnyGameMutation): boolean {
    return useGameStateStore().isEngine && !projecting && !isTableMove(gameMutation)
}

export function stopEngine() {
    running?.host.close()
    running = null
    forgetCardNames()
    useEngineStore().$reset()
}

export function engineChooseOption(index: number, card?: number) {
    const option = useEngineStore().pending?.options.find(o => o.index == index)
    if (option?.kind == 'name_card' && card === undefined) {
        return
    }
    running?.answer?.({ index, card })
}

export function engineGetPassOption(): OptionView | undefined {
    return useEngineStore().pending?.options.find(option => option.kind == 'pass')
}

export function enginePass() {
    const pass = engineGetPassOption()
    if (pass) {
        engineChooseOption(pass.index)
    }
}

export function engineUndoStep() {
    if (useEngineStore().pending?.undo) {
        running?.answer?.({ undo: true })
    }
}

export function engineAllocate(amounts: number[]) {
    if (useEngineStore().pending?.allocation) {
        running?.answer?.({ amounts })
    }
}

export function engineVoteAll(favor: boolean) {
    if (useEngineStore().pending?.votes) {
        running?.answer?.({ favor })
    }
}

function combatOf(view: TableView, seat: number): EngineCombat | null {
    if (!view.combat) {
        return null
    }
    const minions = view.seats.flatMap(seat => [
        ...seat.ready,
        ...seat.torpor,
        ...(seat.incapacitated ?? []),
    ])
    const name = (id: number) =>
        engineCard(id)?.displayName ??
        minions.find(m => m.card.copy == id)?.name ??
        t('engine.combat.unknownMinion')
    const own = (id: number) =>
        view.seats.some(
            other =>
                other.seat == seat &&
                [...other.ready, ...other.torpor, ...(other.incapacitated ?? [])].some(
                    m => m.card.copy == id,
                ),
        )
    const [acting, opposing] = view.combat.minions
    return {
        minions: [name(acting), name(opposing)],
        involved: own(acting) || own(opposing),
        round: view.combat.round,
        range: view.combat.range ?? 'close',
        sides: view.combat.sides.map(side => ({
            name: name(side.minion),
            own: own(side.minion),
            strike: side.strike ? (side.strike.text ?? engineStrikeName(side.strike)) : undefined,
            second: side.second != null ? name(side.second) : undefined,
            secondStrike:
                side.second_strike ?
                    (side.second_strike.text ?? engineStrikeName(side.second_strike))
                :   undefined,
            maneuvers: side.maneuvers,
            presses: side.presses,
        })),
    }
}

// Answer the decision with the user's move, telling why when it can't
export function engineGesture(gameMutation: AnyGameMutation): Validity {
    const validity = decideGesture(gameMutation)
    if (validity.message) {
        useEngineStore().tellNotice(validity.message)
    }
    return validity
}

function decideGesture(gameMutation: AnyGameMutation): Validity {
    const engine = useEngineStore()
    if (!running || !engine.pending) {
        return engine.status ?
                Invalid('validity.engineNotYourDecisionStatus', { status: engine.status })
            :   Invalid('validity.engineNotYourDecision')
    }
    const { pending } = engine
    const matches = matchGesture(running.projection, pending.options, gameMutation)

    if (matches.length == 0) {
        const auto = AUTO_PASSES.find(a => a.from == pending.window && a.moves(gameMutation))
        const pass = engineGetPassOption()
        if (auto && pass) {
            running.deferred = { gameMutation, window: auto.to }
            engineChooseOption(pass.index)
            return VALID
        }
        return Invalid('validity.engineNotPossibleNow', {
            window: engineWindowMessage(pending.window),
        })
    }
    if (matches.length == 1 || matches.every(option => option.text == matches[0].text)) {
        const amount = Math.abs((gameMutation.params.amount as number | undefined) ?? 1)
        const option = matches[0]
        const card = gameMutation.card
        const attrs = card?.minionAttrs
        if (
            option.kind == 'transfer' &&
            card &&
            typeof attrs == 'object' &&
            attrs.capacity > 0 &&
            card.blood + amount > attrs.capacity
        ) {
            engine.tellNotice(msg('engine.notices.capacity', { capacity: attrs.capacity }))
        }
        running.repeat =
            amount > 1 ?
                {
                    kind: option.kind,
                    card: running.projection.roles(option).card?.oid,
                    left: amount - 1,
                }
            :   null
        engineChooseOption(option.index)
        return VALID
    }
    engineNarrowStaging(matches)
    return VALID
}

export function engineOptionCards(option: OptionView): Card[] {
    if (!running) {
        return []
    }
    const { card, minion, actor, target } = running.projection.roles(option)
    return [card, minion, actor, target instanceof Card ? target : undefined].filter(
        (card): card is Card => card !== undefined,
    )
}

export function engineCard(copy: number | null | undefined): Card | undefined {
    return running?.projection.card(copy)
}

export function engineTarget(target: Target | null | undefined): Card | Player | undefined {
    return running?.projection.target(target)
}

export function engineRoles(option: OptionView): EngineRoles {
    return running ? running.projection.roles(option) : {}
}

export function engineZoneRegion(zone: ZoneRef | null | undefined): AnyCardRegion | undefined {
    if (!running || !zone) {
        return undefined
    }
    const player = running.projection.player(zone.seat)
    return (
        zone.zone == 'library' ? player.library
        : zone.zone == 'ash_heap' ? player.ashHeap
        : zone.zone == 'crypt' ? player.crypt
        : zone.zone == 'research' || zone.zone == 'uncontrolled' ? player.uncontrolled
        : player.hand
    )
}

export function engineAlikeCards(card: Card): Card[] {
    return running ? running.projection.alike(card) : [card]
}

export function engineCardOptions(): { card: Card; option: OptionView; label: string }[] {
    const pending = useEngineStore().pending
    if (!running || !pending) {
        return []
    }
    return pending.options.flatMap(option => {
        const label = onCardLabel(option)
        const card = label ? engineOptionCards(option)[0] : undefined
        return label && card ? [{ card, option, label }] : []
    })
}

function showSearch(current: Running) {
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

function project(current: Running, out: EngineOut) {
    projecting = true
    try {
        current.projection.apply(out.view)
        learnCardNames()
        useEngineStore().inCombat = !!out.view.combat
        if (out.type != 'decided' && out.actionEnded) {
            useEngineStore().played = []
        }
        if (out.type != 'over') {
            current.projection.setImpulse(out.seat)
        }
    } finally {
        projecting = false
    }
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

function narrate(current: Running, out: EngineOut) {
    tell(out)
    if (out.type != 'decided') {
        return
    }
    const player = current.projection.player(out.seat)
    const text = out.choice.text ?? ''
    if (out.actionEnded) {
        useEngineStore().played = []
    }
    if (out.choice.kind == 'play' && out.duringAction) {
        useEngineStore().played.push({
            decision: out.decision,
            player: player.name,
            text,
            option: out.choice,
        })
    }
    const cards = engineOptionCards(out.choice)
    if (cards.length > 0 && out.choice.kind != 'pass') {
        useGameBusStore().pingCard(cards[0].oid)
    }
}

export async function runEngine(host: EngineHost, projection: Projection) {
    const engine = useEngineStore()
    engine.looked = null
    const current: Running = {
        host,
        projection,
        answer: null,
        repeat: null,
        deferred: null,
        searchOpened: null,
    }
    running?.host.close()
    running = current
    forgetCardNames()
    engine.rejoining = false
    host.onConnection = lost => {
        if (running === current) {
            engine.rejoining = lost
        }
    }

    try {
        while (running === current) {
            const out = await host.advance()
            if (running !== current) {
                return
            }
            project(current, out)
            if (out.type != 'decided') {
                tell(out)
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
                combat: combatOf(out.view, out.seat),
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
            const answer = await new Promise<Answer>(resolve => {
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
            if (running !== current) {
                return
            }
            if ('amounts' in answer) {
                for (const decided of await host.allocate(out.decision, answer.amounts)) {
                    narrate(current, decided)
                }
                continue
            }
            if ('favor' in answer) {
                narrate(current, await host.voteAll(out.decision, answer.favor))
                continue
            }
            if ('undo' in answer) {
                await host.undo()
                continue
            }
            narrate(current, await host.answer(out.decision, answer.index, answer.card))
        }
    } catch (error) {
        if (running !== current) {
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
