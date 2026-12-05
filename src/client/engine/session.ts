/**
 * The game with the rules engine under way ( GameType.Engine ) : the host it talks to, the
 * projection of its table, and what the interface reads from them or answers through them.
 *
 * Kept apart from the main loop ( driver.ts ) so that what the loop depends on ( gestures,
 * interaction ) and what depends on the loop ( the components ) all reach the game through here.
 */

import type { EngineHost } from '@/client/engine/host.ts'
import type { Projection } from '@/client/engine/projection.ts'
import type { OptionView, Target, ZoneRef } from '@/client/engine/api.ts'
import type {
    EngineAnswer,
    EngineCardOption,
    EngineDeferred,
    EngineRepeat,
    EngineRoles,
} from '@/client/engine/types.ts'
import { Card } from '@/shared/model/Card.ts'
import { Player } from '@/shared/model/Player.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { onCardLabel } from '@/client/engine/gestures.ts'
import { forgetCardNames } from '@/client/engine/cardNames.ts'

export type EngineSession = {
    host: EngineHost
    projection: Projection
    // Answers the decision asked, set while the user is
    answer: ((answer: EngineAnswer) => void) | null
    repeat: EngineRepeat | null
    deferred: EngineDeferred | null
    // The region of the search panel the engine opened
    searchOpened: string | null
}

let session: EngineSession | null = null
let projecting = false

export function engineSession(): EngineSession | null {
    return session
}

// Starts a game, closing the one under way
export function engineStartSession(host: EngineHost, projection: Projection): EngineSession {
    session?.host.close()
    const started: EngineSession = {
        host,
        projection,
        answer: null,
        repeat: null,
        deferred: null,
        searchOpened: null,
    }
    session = started
    forgetCardNames()
    return started
}

export function engineStopSession() {
    session?.host.close()
    session = null
    forgetCardNames()
    useEngineStore().$reset()
}

// Runs what brings the table to the engine's, which is not a move of the user's
export function engineWhileProjecting(run: () => void) {
    projecting = true
    try {
        run()
    } finally {
        projecting = false
    }
}

export function engineIsProjecting(): boolean {
    return projecting
}

/** Answers **/

export function engineChooseOption(index: number, card?: number) {
    const option = useEngineStore().pending?.options.find(o => o.index == index)
    if (option?.kind == 'name_card' && card === undefined) {
        return
    }
    session?.answer?.({ index, card })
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
        session?.answer?.({ undo: true })
    }
}

export function engineAllocate(amounts: number[]) {
    if (useEngineStore().pending?.allocation) {
        session?.answer?.({ amounts })
    }
}

export function engineVoteAll(favor: boolean) {
    if (useEngineStore().pending?.votes) {
        session?.answer?.({ favor })
    }
}

/** The table the engine's ids name **/

export function engineCard(copy: number | null | undefined): Card | undefined {
    return session?.projection.card(copy)
}

export function engineTarget(target: Target | null | undefined): Card | Player | undefined {
    return session?.projection.target(target)
}

export function engineRoles(option: OptionView): EngineRoles {
    return session ? session.projection.roles(option) : {}
}

export function engineOptionCards(option: OptionView): Card[] {
    if (!session) {
        return []
    }
    const { card, minion, actor, target } = session.projection.roles(option)
    return [card, minion, actor, target instanceof Card ? target : undefined].filter(
        (card): card is Card => card !== undefined,
    )
}

export function engineZoneRegion(zone: ZoneRef | null | undefined): AnyCardRegion | undefined {
    if (!session || !zone) {
        return undefined
    }
    const player = session.projection.player(zone.seat)
    return (
        zone.zone == 'library' ? player.library
        : zone.zone == 'ash_heap' ? player.ashHeap
        : zone.zone == 'crypt' ? player.crypt
        : zone.zone == 'research' || zone.zone == 'uncontrolled' ? player.uncontrolled
        : player.hand
    )
}

export function engineAlikeCards(card: Card): Card[] {
    return session ? session.projection.alike(card) : [card]
}

export function engineCardOptions(): EngineCardOption[] {
    const pending = useEngineStore().pending
    if (!session || !pending) {
        return []
    }
    return pending.options.flatMap(option => {
        const label = onCardLabel(option)
        const card = label ? engineOptionCards(option)[0] : undefined
        return label && card ? [{ card, option, label }] : []
    })
}
