import {
    DeckMessage,
    EMPTY_SEATING,
    JoinRoomMessage,
    MultiplayerMessageType,
    PermanentId,
    RollSeatingMessage,
    RoomId,
    RoomRole,
    ScsServerMessage,
    ScsSetupGameMessage,
} from '@/shared/types/multiplayer.ts'
import { MAX_PLAYERS } from '@/shared/const/model.ts'
import { send, sendRefusal } from './wsServer.ts'
import { RoomNotFound, ServerError } from './errors.ts'
import { msg } from '@/shared/i18n/message.ts'
import { ConnectionInfo, Room, SERVER_PERM_ID } from './types.ts'
import logger from './logger.ts'
import { getUser, getUserConnection } from './users.ts'
import * as persistence from './persistence.ts'
import { hasRoom, loadRoom } from './persistence.ts'
import { DeckList } from '@/shared/types/gateway.ts'
import { shuffleArray } from '@/shared/utils.ts'
import { LamportClock } from '@/shared/multiplayer/clock.ts'
import { HistoryStore } from '@/shared/state/history/historyStore.ts'
import { GameId } from '@/shared/types/model.ts'
import { createGameState, getSerializedGame } from './gameState.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { deleteGameState } from '@/shared/registries.ts'
import { electRoomWriter } from '@/shared/multiplayer/roles.ts'

// Active rooms
const rooms = new Map<RoomId, Room>()

/**
 * Restore rooms from persistence
 */

export function restoreRooms(persistedRooms: Room[]): void {
    for (const room of persistedRooms) {
        rooms.set(room.id, room)
    }
}

/**
 * Get room by ID
 */

export function getRoom(roomId: RoomId | null): Room | undefined {
    if (!roomId) {
        return undefined
    }
    return rooms.get(roomId)
}

/**
 * Get room by GameId
 */

export function getRoomByGameId(gameId: GameId | null): Room | undefined {
    for (const room of rooms.values()) {
        if (room.gameId == gameId) {
            return room
        }
    }
    return undefined
}

/**
 * Get room by ID, and throw an exception if undefined
 */
export function ensureRoom(roomId: RoomId | null): Room {
    const room = getRoom(roomId)
    if (!room) {
        throw new RoomNotFound(roomId)
    }
    return room
}

/**
 * Get or create a room
 */
export function getOrCreateRoom(roomId: RoomId, passwordHash: string, hostId: PermanentId): Room {
    let room = rooms.get(roomId)
    if (!room) {
        // An emptied room leaves memory but stays persisted : its host coming back
        // (e.g. after a connection drop) gets it restored. Anyone else claiming a
        // persisted roomId is a squatter.
        const persistedRoom = loadRoom(roomId)
        if (persistedRoom) {
            if (persistedRoom.hostId != hostId) {
                throw new ServerError('serverError.roomIdInUse')
            }
            rooms.set(roomId, persistedRoom)
            logger.info(`Restored room: ${roomId}`)
            return persistedRoom
        }

        // Persisted but unreadable : do not overwrite it
        if (hasRoom(roomId)) {
            throw new ServerError('serverError.roomIdInUse')
        }

        // The first user to join is the host : createGameRoom joins SCS before
        // publishing the room, so nobody else can know the roomId yet.
        room = {
            id: roomId,
            hostId,
            players: new Set(),
            roles: {},
            passwordHash,
            seating: EMPTY_SEATING,
            gameId: null,
            userDecks: {},
            globalClock: new LamportClock(SERVER_PERM_ID),
            objectClocks: {},
            gameState: null,
            history: new HistoryStore(),
            isSavedGame: false,
        }
        rooms.set(roomId, room)
        persistence.saveRoom(room)
        logger.info(`Created room: ${roomId}`)
    }
    return room
}

/**
 * Load saved room from persistence
 */
export function loadSavedGameRoom(roomId: RoomId, gameId: GameId) {
    let room = rooms.get(roomId)

    // It's not in memory, but it's probably in cold storage
    if (!room) {
        room = loadRoom(roomId)
    }

    if (!room) {
        throw new RoomNotFound(roomId)
    }

    if (!room.gameState) {
        throw new ServerError('serverError.noGameState')
    }

    if (room.gameId != gameId) {
        throw new ServerError('serverError.incorrectGameId', { gameId })
    }

    room.isSavedGame = true
    rooms.set(roomId, room)
    return room
}

/**
 * Leave Room
 */
export function leaveRoom(connection: ConnectionInfo): Room | undefined {
    const room = getRoom(connection.roomId)
    if (!room) {
        return
    }

    // Remove player from room
    room.players.delete(connection.permId)
    delete room.userDecks[connection.permId]

    // If room is empty, delete it from memory.
    // Keep it in persistence in case players want to load it later
    if (room.players.size === 0) {
        if (room.gameId) {
            deleteGameState(room.gameId)
        }
        rooms.delete(room.id)
        logger.info(`Deleted empty room: ${room.id}`)
    }
}

/**
 * Get an edulcorated deck list, that is only the number of cards in each stack, without details
 */
export function getEdulcoratedDeckList(deckList: DeckList) {
    const edulcoratedDeck: DeckList = {}
    for (const [cardId, quantity] of Object.entries(deckList)) {
        const cardIdNum = parseInt(cardId)
        if (!isNaN(cardIdNum) && Number.isInteger(quantity)) {
            const firstNum = cardIdNum.toString()[0]
            if (!edulcoratedDeck[firstNum]) {
                edulcoratedDeck[firstNum] = 0
            }
            edulcoratedDeck[firstNum] += quantity
        }
    }
    return edulcoratedDeck
}

/**
 * Handle player joining a room
 */
export async function handleJoinRoom(connection: ConnectionInfo, message: JoinRoomMessage) {
    // Already joined : a duplicate join is harmless
    if (connection.roomId == message.roomId) {
        return
    }
    if (connection.roomId) {
        throw new ServerError('serverError.alreadyInRoom', { roomId: connection.roomId })
    }

    const user = getUser(connection.permId)
    const { roomId, passwordHash, savedGameId } = message

    let room: Room
    if (savedGameId) {
        room = loadSavedGameRoom(roomId, savedGameId)
    } else {
        room = getOrCreateRoom(roomId, passwordHash, connection.permId)
    }

    // Ensure players knows the password when there's one
    if (room.passwordHash && room.passwordHash != passwordHash) {
        sendRefusal(connection.webSocket, msg('serverError.incorrectPassword'))
        return
    }

    // Send the decklists of other connected players to the new player
    for (const permId of room.players.values()) {
        const userDeck = room.userDecks[permId]
        if (!userDeck) {
            continue
        }
        send(connection.webSocket, {
            type: MultiplayerMessageType.Deck,
            permId: permId,
            deckList: getEdulcoratedDeckList(userDeck),
        })
    }

    // Add player to room
    connection.roomId = roomId
    room.players.add(connection.permId)

    logger.info(`Player ${user?.name} joined room ${roomId}`)
}

/**
 * Handle player leaving a room
 */
export async function handleLeaveRoom(connection: ConnectionInfo) {
    const user = getUser(connection.permId)
    const roomId = connection.roomId
    leaveRoom(connection)
    connection.roomId = null
    logger.info(`Player ${user?.name} left room ${roomId}`)
}

/**
 * Handle setting deck list
 */
export async function handleDeck(connection: ConnectionInfo, message: DeckMessage) {
    const room = ensureRoom(connection.roomId)
    room.userDecks[connection.permId] = message.deckList

    logger.info(`Player ${connection.permId} set their deck.`)

    broadcast(room.id, {
        type: MultiplayerMessageType.Deck,
        permId: connection.permId,
        deckList: getEdulcoratedDeckList(message.deckList),
    })
}

/**
 * Same writer election as the clients : the host while connected, else the lowest permId
 */
function isRoomWriter(room: Room, permId: PermanentId): boolean {
    return permId == electRoomWriter(room.hostId, room.players)
}

/**
 * Handle roll seating
 */
export async function handleRollSeating(connection: ConnectionInfo, message: RollSeatingMessage) {
    const room = ensureRoom(connection.roomId)
    const user = getUser(connection.permId)

    // Only the room writer rolls the seating. The client checks this too, but the candidates
    // come from the client, so a peer could otherwise dictate who sits at the table.
    if (!isRoomWriter(room, connection.permId)) {
        sendRefusal(connection.webSocket, msg('serverError.onlyHostRoll'))
        return
    }

    // room.players is every connected websocket, judges and spectators included, so the
    // client declares who the players are.
    const declared = message.candidates
    const candidates = declared.filter(permId => room.players.has(permId))

    if (candidates.length == 0 || candidates.length > MAX_PLAYERS) {
        sendRefusal(connection.webSocket, msg('serverError.invalidSeating'))
        return
    }

    // Generate random seating from players
    const seating = shuffleArray(candidates)

    // Store the seating in the room
    room.seating = seating
    persistence.saveRoom(room)

    logger.info(`Player ${user?.name} rolled seating in room ${room.id}`)

    // Broadcast the seating to all players
    broadcast(room.id, {
        type: MultiplayerMessageType.RollSeating,
        seating: seating,
    })
}

/**
 * Handle game launching
 */
function setupSavedGame(room: Room): GameState {
    const gameState = room.gameState

    if (!gameState) {
        throw new ServerError('serverError.noGameState')
    }

    // Validate that all competing (non-ousted) players are connected
    for (const player of gameState.competingPlayers) {
        if (!room.players.has(player.permId)) {
            throw new ServerError('serverError.playerAbsent', { player: player.permId })
        }
    }

    return gameState
}

function setupNewGame(room: Room, message: ScsSetupGameMessage): GameState {
    const { seating, isFreeTable } = message

    // Enforce seating: only allow launching if seating is set and matches current players
    if (!Array.isArray(seating) || seating.length == 0) {
        throw new ServerError('serverError.seatingRequired')
    }
    if (seating.length > MAX_PLAYERS) {
        throw new ServerError('serverError.invalidSeating')
    }

    // Validate that all seated players are in the room
    for (const permId of seating) {
        if (!room.players.has(permId)) {
            throw new ServerError('serverError.playerAbsent', { player: permId })
        }
    }

    // The declared roles must agree with the seating, else the host is desynced.
    // This also refuses a player seated twice, as there is only one role per user.
    const seatedPlayers = Object.entries(room.roles)
        .filter(([, role]) => role == RoomRole.Player)
        .map(([permId]) => permId)
    if (seatedPlayers.toSorted().join() != seating.toSorted().join()) {
        throw new ServerError('serverError.rolesMismatch')
    }

    // Keep a trace of the seatings that do not come from the server's own roll
    if (room.seating == EMPTY_SEATING || room.seating.join() != seating.join()) {
        logger.info(`Seating picked by the players in room ${room.id}`)
    }
    room.seating = seating

    return createGameState(room, isFreeTable)
}

export async function handleSetupGame(connection: ConnectionInfo, message: ScsSetupGameMessage) {
    const room = ensureRoom(connection.roomId)

    // Only the room writer launches the game, and so only the writer declares the roles.
    // Without this, any user in the room could grant themselves a judge's vision.
    if (!isRoomWriter(room, connection.permId)) {
        sendRefusal(connection.webSocket, msg('serverError.onlyHostLaunch'))
        return
    }

    room.roles = message.roles
    // Relaunching a saved game ignores message.isFreeTable : the restored gameState
    // already carries the mode it was originally created with.
    const gameState = room.isSavedGame ? setupSavedGame(room) : setupNewGame(room, message)

    broadcastTailored(room.id, permId => ({
        type: MultiplayerMessageType.LaunchGame,
        serializedGame: getSerializedGame(gameState, room, permId),
    }))
}

/**
 * Handle ending the game, to get back to a room that waits for a new one
 */
export async function handleNewTable(connection: ConnectionInfo) {
    const room = ensureRoom(connection.roomId)

    if (!isRoomWriter(room, connection.permId)) {
        sendRefusal(connection.webSocket, msg('serverError.onlyHostNewTable'))
        return
    }
    if (!room.gameState) {
        sendRefusal(connection.webSocket, msg('serverError.noGameToEnd'))
        return
    }

    if (room.gameId) {
        deleteGameState(room.gameId)
    }
    room.gameId = null
    room.gameState = null
    room.history = new HistoryStore()
    room.globalClock = new LamportClock(SERVER_PERM_ID)
    room.objectClocks = {}
    room.seating = EMPTY_SEATING
    room.roles = {}
    room.isSavedGame = false
    persistence.saveRoom(room)

    logger.info(`Player ${getUser(connection.permId)?.name} started a new table in room ${room.id}`)

    broadcast(room.id, { type: MultiplayerMessageType.NewTable })
}

/**
 * Broadcast a message to all players in a room
 */
type MessageGetter = (permId: PermanentId) => ScsServerMessage | undefined

// Broadcast with a callback to personnalize the message ( for gameState.knownCards )
export function broadcastTailored(roomId: RoomId, getMessage: MessageGetter) {
    const room = getRoom(roomId)
    if (!room) {
        return
    }

    logger.debug(`Broadcasting to room ${roomId}`)

    for (const permId of room.players.values()) {
        const connection = getUserConnection(permId)
        if (connection) {
            const message = getMessage(permId)
            if (message) {
                send(connection.webSocket, message)
            }
        }
    }
}

export function broadcast(roomId: RoomId, message: ScsServerMessage) {
    broadcastTailored(roomId, () => message)
}
