/**
 * What a move of the user's becomes in a game with the rules engine ( GameType.Engine ) : an
 * answer to the decision asked, a narrowing of it, or a refusal telling why.
 */

import { Invalid, VALID, Validity } from '@/shared/types/state.ts'
import { AnyGameMutation, GameMutationName } from '@/shared/state/gameMutations.ts'
import { LibraryCard } from '@/shared/model/Card.ts'
import { LibraryCardType } from '@/shared/const/model.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { msg } from '@/shared/i18n/message.ts'
import type { OptionView, Window } from '@/client/engine/api.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { matchGesture } from '@/client/engine/gestures.ts'
import { engineNarrowStaging } from '@/client/engine/interaction.ts'
import { engineWindowMessage } from '@/client/engine/labels.ts'
import {
    engineChooseOption,
    engineGetPassOption,
    engineIsProjecting,
    engineSession,
} from '@/client/engine/session.ts'

// The phases a move of the user passes, to make the move in the one that follows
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

// Options that are one and the same choice, whichever is taken : all alike but their index
function alike(a: OptionView, b: OptionView): boolean {
    return JSON.stringify({ ...a, index: 0 }) == JSON.stringify({ ...b, index: 0 })
}

// The moves that take a card out of the hand
const FROM_HAND: GameMutationName[] = ['moveCardToRegion', 'playFaceDown', 'discard']

function fromHand(gameMutation: AnyGameMutation): LibraryCard | undefined {
    const card = gameMutation.card
    return (
            card instanceof LibraryCard &&
                card.region.is.hand &&
                FROM_HAND.includes(gameMutation.name)
        ) ?
            card
        :   undefined
}

// Answer the decision with the user's move, telling why when it can't. A move that is not a
// decision of the user's in an engine game ( a free move on the table, or the projection of the
// engine's own answers ) is left as it is : null
export function engineGesture(gameMutation: AnyGameMutation): Validity | null {
    if (!useGameStateStore().isEngine || engineIsProjecting() || !gameMutation.isDecisionMutation) {
        return null
    }
    const validity = decideGesture(gameMutation)
    if (validity.message) {
        useEngineStore().tellNotice(validity.message)
    }
    if (validity.isValid) {
        rememberDrop(gameMutation)
    }
    return validity
}

// A card played or brought out by dropping it somewhere in play, if the move is that : the card
// and where. A move carrying no coordinates ( a card played with no spot given ) leaves the layout
// to choose
function droppedInPlay(gameMutation: AnyGameMutation) {
    const { card } = gameMutation
    const { x, y, toCardRegion } = gameMutation.params as {
        x?: number
        y?: number
        toCardRegion?: AnyCardRegion
    }
    return (
            gameMutation.name == 'moveCardToRegion' &&
                card &&
                x !== undefined &&
                y !== undefined &&
                toCardRegion?.is.play
        ) ?
            { card, x, y, to: toCardRegion }
        :   undefined
}

// The engine moves the card, the projection puts it where the user dropped it
function rememberDrop(gameMutation: AnyGameMutation) {
    const dropped = droppedInPlay(gameMutation)
    if (dropped) {
        engineSession()?.projection.drop(dropped.card, dropped.x, dropped.y)
    }
}

function decideGesture(gameMutation: AnyGameMutation): Validity {
    const engine = useEngineStore()
    const session = engineSession()
    if (!session || !engine.pending) {
        return engine.status ?
                Invalid('validity.engineNotYourDecisionStatus', { status: engine.status })
            :   Invalid('validity.engineNotYourDecision')
    }
    const { pending } = engine
    const matches = matchGesture(session.projection, pending.options, gameMutation)

    if (matches.length == 0) {
        const auto = AUTO_PASSES.find(a => a.from == pending.window && a.moves(gameMutation))
        const pass = engineGetPassOption()
        if (auto && pass) {
            session.deferred = { gameMutation, window: auto.to }
            engineChooseOption(pass.index)
            return VALID
        }
        return Invalid('validity.engineNotPossibleNow', {
            window: engineWindowMessage(pending.window),
        })
    }
    if (matches.length == 1 || matches.every(option => alike(option, matches[0]))) {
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
        session.repeat =
            amount > 1 ?
                {
                    kind: option.kind,
                    card: session.projection.roles(option).card?.oid,
                    left: amount - 1,
                }
            :   null
        engineChooseOption(option.index)
        return VALID
    }
    engineNarrowStaging(matches)
    // The card stays where it was dropped while the user settles the rest ( cancelling brings it back )
    const dropped = droppedInPlay(gameMutation)
    if (dropped) {
        // A card dropped before, its choice left : back in the hand
        session.projection.unpreview()
        session.projection.preview(dropped.card, dropped.to, dropped.x, dropped.y)
    }
    return VALID
}
