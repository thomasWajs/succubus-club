import { send, sendError, sendRefusal } from './wsServer.ts'
import { errorMessageOf, reasonId, reportError, ServerError, UserNotIdentified } from './errors.ts'
import { msg } from '@/shared/i18n/message.ts'
import logger from './logger.ts'
import { broadcastTailored, ensureRoom } from './rooms.ts'
import {
    EMPTY_SEATING,
    MultiplayerMessageType,
    MutationSyncMode,
    PackedGameMutation,
    PermanentId,
    RoomRole,
    RoomRoles,
    ScsChatMessage,
    ScsGameMutationMessage,
    ScsGameStateMessage,
    ScsMutationRejectedMessage,
    ScsRandomResultRequestMessage,
    ScsSendChatMessage,
    ScsShuffleCardRegionMessage,
    SerializedCard,
    SerializedMultiplayerGame,
} from '@/shared/types/multiplayer.ts'
import { ConnectionInfo, RateLimitInfo, Room, SERVER_PERM_ID, StartedRoom } from './types.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { setupMultiplayerGameState } from '@/shared/state/setup.ts'
import { getUser } from './users.ts'
import { KnownCards, NO_BLOCK } from '@/shared/types/state.ts'
import { anyoneCanSee, canSeeOrPeek } from '@/shared/state/cards/cardVisibility.ts'
import { UNKNOWN_MINION_ATTRS, UNKNOWN_VAMPIRE_ATTRS } from '@/shared/model/Card.ts'
import {
    hashObject,
    packGameMutation,
    rehydrateCard,
    serializeGameState,
    serializeHistory,
    serializeValueRecursive,
    unpackGameMutation,
} from '@/shared/serialization.ts'
import { getAuthorColorRgba } from '@/shared/colors.ts'
import { ChatMessage } from '@/shared/types/history.ts'
import * as persistence from './persistence.ts'
import { generateCardOid } from '@/shared/state/ids.ts'
import { CardOid } from '@/shared/types/model.ts'
import { AnyGameMutation, GameMutationId, gameMutations } from '@/shared/state/gameMutations.ts'
import { GAME_STATE_VERSION } from '@/shared/const/multiplayer.ts'
import { ClockCompare, VectorClock } from '@/shared/multiplayer/clock.ts'

const RATE_LIMIT_WINDOW = 1000 // 1 second
const RATE_LIMIT_MAX = 50 // Max mutations per window

const CHAT_MAX_LENGTH = 500 // Max characters per chat message

/**
 * Track rate limits for each user
 */
const rateLimits = new Map<PermanentId, RateLimitInfo>()

/**
 * Check rate limit for a player
 */
function checkRateLimit(permId: PermanentId): boolean {
    const now = Date.now()
    const info = rateLimits.get(permId)

    if (!info || now - info.windowStart > RATE_LIMIT_WINDOW) {
        // Start new window
        rateLimits.set(permId, { count: 1, windowStart: now })
        return true
    }

    if (info.count >= RATE_LIMIT_MAX) {
        return false // Rate limit exceeded
    }

    info.count++
    return true
}

/**
 * Create initial game state for launching a game
 */
export function createGameState(room: Room, isFreeTable: boolean): GameState {
    if (!room.seating || room.seating == EMPTY_SEATING) {
        throw new ServerError('serverError.noSeating')
    }

    const gameState = new GameState()
    // Games are strict In SCS, that's the whole point
    gameState.isStrictGame = true
    gameState.isFreeTable = isFreeTable
    const seatedUsers = room.seating.map(permId => getUser(permId))
    setupMultiplayerGameState(gameState, seatedUsers, room.userDecks)

    room.gameId = gameState.gameId
    room.gameState = gameState
    persistence.saveRoom(room)

    return gameState
}

/**
 * Get player for a game state (returns undefined if not found)
 */
export function getPlayer(gameState: GameState, permId: PermanentId) {
    const playerOid = gameState.usersToPlayer[permId]
    return playerOid ? gameState.players[playerOid] : undefined
}

/**
 * In a game state, get cards that are known by a given user
 */
export function getKnownCards(
    gameState: GameState,
    permId: PermanentId,
    roles: RoomRoles,
): KnownCards {
    const userKnownCards: KnownCards = {}
    // A judge oversees the game : they see and peek every card
    const isJudge = roles[permId] == RoomRole.Judge
    const player = getPlayer(gameState, permId)
    for (const card of Object.values(gameState.cards)) {
        if (
            card.krcgId &&
            (isJudge || anyoneCanSee(card) || (player && canSeeOrPeek(player, card)))
        ) {
            userKnownCards[card.oid] = card.krcgId
        }
    }
    return userKnownCards
}

/**
 * Hide the attributes of a card the user doesn't know, to avoid leaking info on hidden
 * cards. Does nothing for a card they know.
 *
 * A crypt card keeps the UNKNOWN markers : everyone can see it's a crypt card, and
 * that's exactly the state CryptCard builds by default. It also has to keep them, as
 * initMinionAttrs only refills attrs that hold the marker.
 * A library card drops them entirely : being an ally is hidden information, and
 * LibraryCard.initMinionAttrs recreates them on reveal.
 */
function redactUnknownCard(card: SerializedCard, knownCards: KnownCards) {
    if (card.oid in knownCards) {
        return
    }

    if (card.isCrypt) {
        card.minionAttrs = UNKNOWN_MINION_ATTRS
        card.vampireAttrs = UNKNOWN_VAMPIRE_ATTRS
    } else {
        delete card.minionAttrs
        delete card.vampireAttrs
    }
}

/**
 * Redact a mutation before broadcasting it to one user.
 *
 * Mutations normally reference cards by oid, but the shuffle mutation embeds them by
 * value ( see handleShuffleCardRegion ), so its params leak the attrs of every shuffled
 * card, in the new order, to everyone. They must be redacted per recipient.
 */
function redactPackedMutation(
    gameMutation: PackedGameMutation,
    knownCards: KnownCards,
): PackedGameMutation {
    if (!Array.isArray(gameMutation.p.shuffledCards)) {
        return gameMutation
    }

    // Deep copy : every recipient gets their own redaction of the same source cards
    const redacted = JSON.parse(JSON.stringify(gameMutation)) as PackedGameMutation
    for (const card of redacted.p.shuffledCards as unknown as SerializedCard[]) {
        redactUnknownCard(card, knownCards)
    }

    return redacted
}

/**
 * Get a serialized game for launch or resync
 */
export function getSerializedGame(
    gameState: GameState,
    room: Room,
    permId: PermanentId,
): SerializedMultiplayerGame {
    const knownCards = getKnownCards(gameState, permId, room.roles)
    const userGameState = { ...gameState, knownCards } as GameState
    const serializedGameState = serializeGameState(userGameState)

    // Hide the attrs of hidden cards.
    // When setting up the game, each users know only its own crypt and starting hand.
    // When resyncing, he will know more.
    // staleCards matters as much as cards : shuffling keeps the same card object in both,
    // so a stale entry carries the *new* oid of a shuffled card.
    for (const card of Object.values(serializedGameState.cards)) {
        redactUnknownCard(card, knownCards)
    }
    for (const card of Object.values(serializedGameState.staleCards)) {
        redactUnknownCard(card, knownCards)
    }

    const objectClocks = Object.fromEntries(
        Object.entries(room.objectClocks).map(([versioningId, clock]) => [
            versioningId,
            clock.version,
        ]),
    )

    return {
        version: GAME_STATE_VERSION,
        gameState: serializedGameState,
        history: serializeHistory(room.history, true),
        globalVersion: room.globalClock.advance(SERVER_PERM_ID),
        objectClocks,
        // We don't need those in SCS mode
        mutationVersions: {},
    }
}

/**
 * Validate before applying in-game messages ( mutations, shuffle, resync )
 */
function validateBeforeGameMessage(connection: ConnectionInfo): StartedRoom {
    // Check the user is identified
    if (!connection.permId) {
        throw new UserNotIdentified()
    }

    // Check rate limit
    if (!checkRateLimit(connection.permId)) {
        logger.warn(`Rate limit exceeded for user ${connection.permId}`)
        throw new ServerError('serverError.rateLimit')
    }

    // Get room and its game state
    const room = ensureRoom(connection.roomId)

    if (!room.gameId || !room.gameState) {
        logger.warn(`Game not launched for user ${connection.permId} in room ${room.id}`)
        throw new ServerError('serverError.gameNotLaunched')
    }

    return room as StartedRoom
}

/**
 * Is this invalid mutation only late, with nothing to tell its author ?
 *
 * Several players can click the same button at the same time, or act on something another
 * player just ended. The author already applied the mutation, so it is harmless only when
 * their state ends up the same as ours. It must also not lose anything they announced ( a
 * vote, a block... ), and never be an Ordered mutation : those need a rollback.
 */
function isHarmlessRace(mutation: AnyGameMutation, gameState: GameState): boolean {
    // Ending an action also clears the target arrows. Other ways to end it do not ( an undo, a
    // change of phase ), and would leave the author with a different state.
    const isActionCleared = !gameState.action && gameState.targetDeclarations.length == 0

    switch (mutation.name) {
        case 'ACTION_endAction':
            return isActionCleared

        // Closing the referendum ends its action too
        case 'REFERENDUM_close':
            return !gameState.referendum && isActionCleared

        // A referendum is always called empty, whoever calls it
        case 'REFERENDUM_call':
            return gameState.referendum !== null

        // The countdown is gone with the referendum
        case 'REFERENDUM_startLastCall':
        case 'REFERENDUM_interruptLastCall':
            return !gameState.referendum

        // Not blocking an action that is over. A real block attempt is still refused.
        case 'ACTION_declareBlock':
            return (
                !gameState.action &&
                (mutation.params.block === null || mutation.params.block === NO_BLOCK)
            )

        // Changes nothing in the game state
        case 'UI_pingCard':
            return true

        default:
            return false
    }
}

/**
 * Tell the sender to roll back an Ordered mutation it already applied.
 */
function rejectMutation(
    connection: ConnectionInfo,
    room: StartedRoom,
    mutation: AnyGameMutation,
    gameMutationId: GameMutationId,
) {
    const rejectionMessage: ScsMutationRejectedMessage = {
        type: MultiplayerMessageType.MutationRejected,
        // The id of the sender : recomputed here, it could differ
        gameMutationId,
        // Hand the sender our authoritative clock so it can reconcile and converge,
        // instead of endlessly resending mutations that stay concurrent.
        versioningId: mutation.versioningId,
        version: room.objectClocks[mutation.versioningId]?.version ?? {},
    }
    send(connection.webSocket, rejectionMessage)
}

/**
 * Handle game mutation from client
 */
export async function handleGameMutation(
    connection: ConnectionInfo,
    message: ScsGameMutationMessage,
) {
    try {
        let room = validateBeforeGameMessage(connection)

        const mutation = unpackGameMutation(message.gameMutation)
        // Verify mutation author matches sender
        if (mutation.author.permId !== connection.permId) {
            logger.warn(
                `Mutation author mismatch: ${mutation.author.permId} !== ${connection.permId}`,
            )
            throw new ServerError('serverError.authorMismatch')
        }

        // Validate mutation
        const validity = mutation.canApply()
        if (!validity.isValid) {
            if (isHarmlessRace(mutation, room.gameState)) {
                logger.debug(`Ignoring late mutation ${mutation.name} in room ${room.id}`)
                return
            }

            // The sender already applied it and advanced its clock : without a rollback, the
            // other clients would wait forever for the tick that was refused.
            if (mutation.syncMode == MutationSyncMode.Ordered) {
                rejectMutation(connection, room, mutation, message.gameMutationId)
            }

            logger.warn(`Invalid mutation ${mutation.name}: ${validity.reason}`)
            throw new ServerError(
                'serverError.invalidMutation',
                { reason: validity.message ?? msg('log.raw', { text: validity.reason }) },
                `${mutation.name}, ${reasonId(validity.message)}`,
            )
        }

        room.globalClock.update(message.globalVersion)

        if (mutation.syncMode == MutationSyncMode.Ordered) {
            if (!message.version) {
                throw new ServerError('serverError.missingVersion')
            }

            room.objectClocks[mutation.versioningId] ??= new VectorClock()
            const clock = room.objectClocks[mutation.versioningId]

            if (clock.compare(message.version) == ClockCompare.Concurrent) {
                logger.info(
                    `Conflict detected for mutation ${mutation.name} (${message.gameMutationId}) in room ${room.id}, rejecting`,
                )
                rejectMutation(connection, room, mutation, message.gameMutationId)
                return
            }

            clock.merge(message.version)
        }

        // Apply mutation
        mutation.apply()

        // Store in history
        room.history.addGameMutation(mutation)

        logger.debug(`Applied mutation ${mutation.name} to room ${room.id}`)

        // Persist updated game state, history, and room clocks
        persistence.saveRoom(room)

        // Broadcast mutation to all players in the room
        broadcastTailored(room.id, permId => {
            const knownCards = getKnownCards(room.gameState, permId, room.roles)
            return {
                ...message,
                gameMutation: redactPackedMutation(message.gameMutation, knownCards),
                knownCards,
            }
        })
    } catch (error) {
        logger.error(`Error applying mutation: ${error}`)
        reportError(error)
        sendError(connection.webSocket, errorMessageOf(error))
    }
}

/**
 * Handle a chat message. Chat is allowed both before and during the game, so we
 * don't require a game state. The message is stored in the room's authoritative
 * history ( so it is part of resync snapshots and persisted ) and rebroadcast to
 * everyone in the room, including the sender.
 */
export function handleChat(connection: ConnectionInfo, message: ScsSendChatMessage) {
    try {
        if (!connection.permId) {
            throw new UserNotIdentified()
        }
        if (!checkRateLimit(connection.permId)) {
            logger.warn(`Rate limit exceeded for user ${connection.permId}`)
            throw new ServerError('serverError.rateLimit')
        }

        const room = ensureRoom(connection.roomId)

        // Once the game has started, only players and judges may chat. Spectators
        // ( including users who joined after the start, absent from room.roles ) are muted.
        if (room.gameState) {
            const role = room.roles[connection.permId]
            if (role != RoomRole.Player && role != RoomRole.Judge) {
                sendRefusal(connection.webSocket, msg('serverError.spectatorChat'))
                return
            }
        }

        const text = (message.text ?? '').trim().slice(0, CHAT_MAX_LENGTH)
        if (!text) {
            return
        }

        // The author is set server-side to prevent impersonation : the player's name
        // and colour once the game is running, otherwise the room user's name.
        const user = getUser(connection.permId)
        let authorName = user?.name ?? 'Unknown'
        let authorColorRgba: string | undefined
        if (room.gameState) {
            const player = getPlayer(room.gameState, connection.permId)
            if (player) {
                authorName = player.name
                authorColorRgba = getAuthorColorRgba(player.rgbaColor)
            }
        }

        const chatMessage: ChatMessage = {
            text,
            timestamp: new Date(),
            authorName,
            authorColorRgba,
        }

        room.history.addChatMessage(chatMessage)
        persistence.saveRoom(room)

        // Flat wire shape ( like ScsDeckMessage ) so the shared chat handler reads it.
        const chatServerMessage: ScsChatMessage = {
            type: MultiplayerMessageType.Chat,
            text: chatMessage.text,
            timestamp: serializeValueRecursive(chatMessage.timestamp) as string,
            authorName: chatMessage.authorName,
            authorColorRgba: chatMessage.authorColorRgba,
        }
        // Skip the sender : they echo their own message locally for instant feedback.
        broadcastTailored(room.id, permId =>
            permId == connection.permId ? undefined : chatServerMessage,
        )
    } catch (error) {
        logger.error(`Error handling chat: ${error}`)
        reportError(error)
        sendError(connection.webSocket, errorMessageOf(error))
    }
}

/**
 * Handle shuffle request from client
 */
export async function handleShuffleCardRegion(
    connection: ConnectionInfo,
    message: ScsShuffleCardRegionMessage,
) {
    try {
        const room = validateBeforeGameMessage(connection)
        const gameState = room.gameState

        const cardRegion = gameState.cardRegions[message.cardRegionOid]
        const player = getPlayer(gameState, connection.permId)

        if (!cardRegion) {
            throw new ServerError('serverError.regionNotFound')
        }
        if (!player) {
            throw new ServerError('serverError.playerNotFound')
        }

        // Prevent multiple shuffle
        const lastMutation = room.history.getLastMutationForPlayer(player.oid)
        if (lastMutation && lastMutation.serializedMutation.name == 'shuffle') {
            sendRefusal(connection.webSocket, msg('alerts.alreadyShuffled'))
            return
        }

        logger.debug(`Shuffling ${cardRegion.name} for room ${room.id}`)

        // Generate new OIDs for all cards in the region,
        // so users can't track the new positions
        // A partial shuffle only renews the OIDs of the chosen cards
        const subset =
            message.cardsOid ?
                message.cardsOid.filter(oid => cardRegion.cardsOid.includes(oid))
            :   undefined
        const chosenOids = new Set(subset ?? cardRegion.cardsOid)
        const newOids = new Map<CardOid, CardOid>()
        for (const oldOid of cardRegion.cardsOid) {
            if (!chosenOids.has(oldOid)) {
                continue
            }
            const newOid = generateCardOid()
            newOids.set(oldOid, newOid)
            const card = gameState.cards[oldOid]
            if (card) {
                // Store a snapshot for history deserialization, under the old oid.
                // It has to be a separate object holding the old oid : the live card is
                // about to get the new one, and staleCards is keyed by card.oid on
                // rehydration. Keeping the live card here would both alias the history
                // to a mutating object, and land under the new oid on the clients.
                // This mirrors what the shuffle mutation does client-side.
                rehydrateCard(
                    gameState,
                    JSON.parse(JSON.stringify(card)) as SerializedCard,
                    'staleCards',
                )
                // Update the card's oid
                card.oid = newOid
                // Move the card to the new key
                gameState.cards[newOid] = card
                // Delete the old key
                delete gameState.cards[oldOid]

                if (gameState.knownCards[oldOid]) {
                    gameState.knownCards[newOid] = gameState.knownCards[oldOid]
                    delete gameState.knownCards[oldOid]
                }

                if (oldOid in gameState.revelations) {
                    gameState.revelations[newOid] = gameState.revelations[oldOid]
                    delete gameState.revelations[oldOid]
                }
            }
        }

        // Generate shuffled order with new OIDs
        const shuffledOrder = cardRegion
            .generateShuffledCardsOrder(subset)
            .map(oid => newOids.get(oid) ?? oid)

        logger.debug(`Shuffled ${cardRegion.name}: ${newOids.size} cards`)

        // Serialize the shuffled cards
        const serializedShuffledCards = [...newOids.values()].map(newOid =>
            JSON.parse(JSON.stringify(gameState.cards[newOid])),
        )

        const shuffleMutation = gameMutations.shuffle.createMutation(player, {
            cardRegion,
            previousCardsOrder: [...cardRegion.cardsOid],
            cardsOrder: shuffledOrder,
            shuffledCards: serializedShuffledCards,
        })

        const packedShuffleMutation = packGameMutation(shuffleMutation)
        // Packing will transform cards into their oid, we need to override this behaviour
        packedShuffleMutation.p.shuffledCards = serializedShuffledCards

        const mutationMessage: ScsGameMutationMessage = {
            type: MultiplayerMessageType.GameMutation,
            gameMutation: packedShuffleMutation,
            gameMutationId: shuffleMutation.id,
            globalVersion: message.globalVersion,
            version: message.version,
        }

        // Apply mutation through the normal pipeline (validates, applies, persists, broadcasts)
        await handleGameMutation(connection, mutationMessage)
    } catch (error) {
        logger.error(`Error shuffling card region: ${error}`)
        reportError(error)
        sendError(connection.webSocket, errorMessageOf(error))
    }
}

/**
 * Handle random result request from client (coin flip or d6 roll)
 */
export async function handleRandomResultRequest(
    connection: ConnectionInfo,
    message: ScsRandomResultRequestMessage,
) {
    try {
        const room = validateBeforeGameMessage(connection)
        const gameState = room.gameState

        const player = getPlayer(gameState, connection.permId)
        if (!player) {
            throw new ServerError('serverError.playerNotFound')
        }

        const max = message.randomType === 'coin' ? 2 : 6
        const result = Math.floor(Math.random() * max) + 1

        logger.debug(`Random result for ${message.randomType}: ${result} in room ${room.id}`)

        const randomResultMutation = gameMutations.randomResult.createMutation(player, {
            randomType: message.randomType,
            result,
        })

        const packedMutation = packGameMutation(randomResultMutation)

        const mutationMessage: ScsGameMutationMessage = {
            type: MultiplayerMessageType.GameMutation,
            gameMutation: packedMutation,
            gameMutationId: randomResultMutation.id,
            globalVersion: message.globalVersion,
        }

        await handleGameMutation(connection, mutationMessage)
    } catch (error) {
        logger.error(`Error handling random result request: ${error}`)
        reportError(error)
        sendError(connection.webSocket, errorMessageOf(error))
    }
}

/**
 * Handle game state resync request from client
 * Used when a client reconnects or needs to recover from disconnection.
 */
export function handleRequestResync(connection: ConnectionInfo): void {
    try {
        const room = validateBeforeGameMessage(connection)

        const mutationMessage: ScsGameStateMessage = {
            type: MultiplayerMessageType.GameState,
            serializedGame: getSerializedGame(room.gameState, room, connection.permId),
            hash: hashObject(room.gameState),
        }

        send(connection.webSocket, mutationMessage)

        logger.debug(`Resync sent for room ${room.id}, player ${connection.permId}`)
    } catch (error) {
        logger.error(`Resync failed: ${error}`)
        reportError(error)
        sendError(
            connection.webSocket,
            msg('serverError.resyncFailed', { reason: errorMessageOf(error) }),
        )
    }
}
