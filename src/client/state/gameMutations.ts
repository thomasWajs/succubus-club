import { useCoreStore } from '@/client/store/core.ts'
import { useBusStore, useGameBusStore } from '@/client/store/bus.ts'
import { GameType, Invalid, VALID, Validity } from '@/shared/types/state.ts'
import { broadcastGameMutation } from '@/client/multiplayer/room.ts'
import { enqueueBotMutation } from '@/client/bot/mutationQueue.ts'
import {
    AnyGameMutation,
    createMutation,
    GameMutation,
    GameMutationClassType,
    GameMutationParams,
    gameMutations,
    PingCard,
    ResolveAction,
    ResolveBlock,
} from '@/shared/state/gameMutations.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { Player } from '@/shared/model/Player.ts'
import { MutationHistoryEntry } from '@/shared/types/history.ts'
import { deserializeGameMutation } from '@/shared/serialization.ts'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { CommunicationMode } from '@/shared/types/multiplayer.ts'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import {
    sendRandomResultRequest,
    sendShuffleRequest,
} from '@/client/multiplayer/communication/scs.ts'
import { getLogger } from '@/shared/registries.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { getShuffleSelection } from '@/client/utils.ts'
import { NotInAGameRoom } from '@/client/types.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineGesture, isEngineProjecting } from '@/client/engine/driver.ts'
import { isEngineGame } from '@/client/engine/mode.ts'

/**
 * Apply the mutation locally, if it's valid.
 */
export function applyMutationIfValid(gameMutation: AnyGameMutation) {
    const validity = gameMutation.canApply()
    if (validity.isValid) {
        gameMutation.apply()

        try {
            if (isEngineGame()) {
                gameMutation._isUserCancellable = false
            }
            useHistoryStore().addGameMutation(gameMutation)

            // Special handlings
            if (gameMutation instanceof ResolveAction || gameMutation instanceof ResolveBlock) {
                useCoreStore().conductor?.onActionResolve()
            }

            if (gameMutation instanceof PingCard) {
                // This one is kinda special : we update the game bus instead of the game state
                useGameBusStore().pingCard(gameMutation.params.card.oid)
            }
        } catch (error) {
            getLogger().captureException(error)
        }
    }
}

const ENGINE_USER_MUTATIONS = /^(moveCard|UI_.*)$/

/**
 * In multiplayer, apply immediately.
 * With TrainBot, enqueue the mutation to maintain correct ordering.
 */
export function applyMutationLocally(gameMutation: AnyGameMutation) {
    if (useGameStateStore().gameType == GameType.TrainBot) {
        enqueueBotMutation(gameMutation)
    } else {
        applyMutationIfValid(gameMutation)
    }
}

/**
 * If the mutation is valid, apply it locally AND broadcast it to other players.
 * Alert the user if the mutation is invalid.
 */
export function dispatchMutation(gameMutation: AnyGameMutation) {
    const gameState = useGameStateStore()
    const bus = useBusStore()

    if (isEngineGame() && !isEngineProjecting() && !ENGINE_USER_MUTATIONS.test(gameMutation.name)) {
        const validity = engineGesture(gameMutation)
        if (!validity.isValid) {
            useEngineStore().tellNotice(validity.reason)
        }
        return validity
    }

    const validity = gameMutation.canApply()
    if (!validity.isValid) {
        bus.alertWarning(validity.reason)
        return validity
    }

    applyMutationLocally(gameMutation)

    if (gameState.gameType == GameType.Multiplayer) {
        broadcastGameMutation(gameMutation).catch(error => {
            if (error instanceof NotInAGameRoom) {
                bus.alertError(
                    "Oops, looks like you've been disconnected. Refresh the page to reconnect.",
                )
            } else {
                getLogger().captureException(error)
            }
        })
    }

    return VALID
}

/**
 * A player act on the game : create the mutation and dispatch it.
 */
export function act<
    ParamsType extends GameMutationParams,
    GMClass extends GameMutation<ParamsType>,
>(
    gameMutationClass: GameMutationClassType<ParamsType, GMClass>,
    author: Player,
    params: ParamsType,
): Validity {
    const gameMutation = createMutation(gameMutationClass, author, params)
    return dispatchMutation(gameMutation)
}

/**
 * Shorthand when self player act on the game.
 */
export function actSelf<
    ParamsType extends GameMutationParams,
    GMClass extends GameMutation<ParamsType>,
>(gameMutationClass: GameMutationClassType<ParamsType, GMClass>, params: ParamsType): Validity {
    const players = usePlayersStore()
    // spectators can't act on the game
    if (players.isSpectator) {
        return Invalid("Spectators can't act on the game")
    }
    // In Puppeteer / Free Table the self player is the active player, which doesn't
    // exist when every player is ousted
    if (!players.selfPlayer) {
        return Invalid('Cannot act without a self player')
    }
    return act(gameMutationClass, players.selfPlayer, params)
}

/**
 * Cancel
 */

export function cancelMutation(mutationEntry: MutationHistoryEntry) {
    if (!mutationEntry.isUserCancellable) {
        throw new Error('Cannot cancel this type of mutation')
    }
    const mutation = deserializeGameMutation(mutationEntry.serializedMutation)
    dispatchMutation(mutation.getCancelMutation())
}

// Undo the last action of the self player, with the mutations grouped with it ( see
// nextUndoGroup )
export function undoLastAction() {
    for (const mutationEntry of useHistoryStore().nextUndoGroup) {
        cancelMutation(mutationEntry)
    }
}

/**
 * Shuffle Card Region
 */

export async function shuffleCardRegion(cardRegion: AnyCardRegion) {
    const selection = getShuffleSelection(cardRegion)
    const subset = selection.length ? selection : undefined
    const players = usePlayersStore()
    const history = useHistoryStore()
    const multiplayer = useMultiplayerStore()
    const bus = useBusStore()
    const gameState = useGameStateStore()

    if (!players.selfPlayer) {
        return
    }

    // Prevent multiple shuffle
    const lastMutation = history.getLastMutationForPlayer(players.selfPlayer.oid)
    if (lastMutation && lastMutation.serializedMutation.name == 'shuffle') {
        bus.alertWarning(`This stack is already shuffled.`)
        return
    }

    // For SCS mode, request server-side shuffle
    if (gameState.gameType == GameType.Multiplayer) {
        const gameRoom = multiplayer.currentGameRoom

        if (gameRoom && gameRoom.communication == CommunicationMode.SCS) {
            if (gameState.isStrictGame && cardRegion.owner?.oid != players.selfPlayer.oid) {
                bus.alertWarning(`[Strict game] Players can only shuffle their own cards.`)
                return
            }

            await sendShuffleRequest(cardRegion, subset)
            return
        }
    }

    // For other modes, use client-side shuffle
    gameMutations.shuffle.actSelf({
        cardRegion,
        cardsOrder: cardRegion.generateShuffledCardsOrder(subset),
        previousCardsOrder: [...cardRegion.cardsOid],
    })
}

/**
 * Roll Random Result ( Coin Flip / D6 Roll )
 */

export function rollRandomResult(randomType: 'coin' | 'd6') {
    const multiplayer = useMultiplayerStore()
    const gameState = useGameStateStore()

    // For SCS mode, request server-side random result
    if (gameState.gameType == GameType.Multiplayer) {
        const gameRoom = multiplayer.currentGameRoom
        if (gameRoom && gameRoom.communication == CommunicationMode.SCS) {
            sendRandomResultRequest(randomType)
            return
        }
    }

    // For other modes, generate the result client-side
    const max = randomType === 'coin' ? 2 : 6
    const result = Math.floor(Math.random() * max) + 1
    gameMutations.randomResult.actSelf({ randomType, result })
}
