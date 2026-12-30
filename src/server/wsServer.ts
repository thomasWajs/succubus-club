import http from 'http'
import { WebSocket, WebSocketServer } from 'ws'
import {
    handleDeck,
    handleJoinRoom,
    handleLeaveRoom,
    handleNewTable,
    handleRollSeating,
    handleSetupGame,
    leaveRoom,
} from './rooms'
import { errorMessageOf, reportError, reportRefusal, RoomNotFound } from './errors.ts'
import { Message, msg } from '@/shared/i18n/message.ts'

import {
    handleChat,
    handleGameMutation,
    handleRandomResultRequest,
    handleRequestResync,
    handleShuffleCardRegion,
} from './gameState.ts'
import {
    ErrorMessage,
    MultiplayerMessageType,
    SCS_CLOSE_CLIENT_OUTDATED,
    SCS_CLOSE_SERVER_OUTDATED,
    ScsClientMessage,
    ScsServerMessage,
    ScsVersionMismatchMessage,
} from '@/shared/types/multiplayer.ts'
import { compareVersions } from '@/shared/multiplayer/version.ts'
import { CURRENT_VERSION } from '@/shared/version.mjs'
import { ClientId, ConnectionInfo } from './types.ts'
import { generateClientId } from '@/shared/state/ids.ts'
import { getUser, getUserConnection, handleSetUser, removeUser } from './users.ts'
import { captureException } from './capture.ts'
import logger from './logger.ts'
import { cleanupOldGames } from './persistence.ts'
import { isBanned, recordFailedConnection } from './banlist.ts'

const PORT = parseInt(process.env.SCS_PORT ?? '3001')

const SETUSER_TIMEOUT_MS = 30_000 // 30 seconds

// How often we ping each client to keep the connection warm (below common
// reverse-proxy / NAT idle timeouts) and to detect dead sockets. A client that
// fails to pong before the next tick is considered gone and terminated.
const HEARTBEAT_INTERVAL_MS = 30_000 // 30 seconds

// Comma-separated list of origins allowed to connect. When empty, all origins are allowed.
const allowedOrigins = (process.env.SCS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0)

/**
 * Resolve the client's remote address, honoring reverse-proxy headers.
 */
function getRemoteAddress(request: http.IncomingMessage): string {
    return (
        (request.headers['x-real-ip'] as string) ??
        request.headers['x-forwarded-for']?.toString().split(',')[0].trim() ??
        request.socket.remoteAddress
    )
}

/**
 * Check whether a client origin is allowed to connect.
 * An allowed entry matches either the full origin (e.g. "http://localhost:666")
 * or just the hostname (e.g. "localhost"), ignoring scheme and port.
 */
function isOriginAllowed(origin: string | undefined): boolean {
    if (!origin) {
        return false
    }
    if (allowedOrigins.includes(origin)) {
        return true
    }
    try {
        return allowedOrigins.includes(new URL(origin).hostname)
    } catch {
        return false
    }
}

// Track all active connections
const connections = new Map<ClientId, ConnectionInfo>()

const server = http.createServer()
export let wsServer = new WebSocketServer({
    server,
    verifyClient: ({ origin, req }, done) => {
        const remoteAddress = getRemoteAddress(req)

        if (isBanned(remoteAddress)) {
            logger.warn(`Rejected connection from ${remoteAddress} - banned IP`)
            done(false, 403, 'Forbidden')
            return
        }

        if (isOriginAllowed(origin)) {
            done(true)
            return
        }

        logger.warn(`Rejected connection from ${remoteAddress} - disallowed origin: ${origin}`)
        done(false, 403, 'Forbidden origin')
    },
})

/**
 * Handle new client connections
 */
wsServer.on('connection', (webSocket: WebSocket, request) => {
    const remoteAddress = getRemoteAddress(request)

    logger.info('New client connected : ' + remoteAddress)

    const clientId = generateClientId()

    // Initialize connection info
    connections.set(clientId, {
        clientId,
        webSocket,
        remoteAddress,
        permId: '', // Will be set on setUser
        roomId: null, // Will be set on joinRoom
        isAlive: true, // Heartbeat: healthy until proven otherwise
    })

    // Heartbeat: the browser auto-replies to our pings with a pong.
    webSocket.on('pong', () => {
        const connection = connections.get(clientId)
        if (connection) {
            connection.isAlive = true
        }
    })

    // Client must send a SetUser message promptly, or get disconnected
    let setUserTimeout: ReturnType<typeof setTimeout> | null = null
    setUserTimeout = setTimeout(() => {
        const connection = connections.get(clientId)
        if (connection && !connection.permId) {
            logger.info(`Disconnecting client ${clientId} - no SetUser received within 30s`)

            recordFailedConnection(connection.remoteAddress)

            handleDisconnect(connection)

            try {
                webSocket.close(1002, 'SetUser timeout')
            } catch {}

            connections.delete(clientId)
        }
    }, SETUSER_TIMEOUT_MS).unref() // .unref() prevents keeping process alive

    /**
     * Handle incoming messages
     */
    webSocket.on('message', async (data: Buffer) => {
        try {
            const message: ScsClientMessage = JSON.parse(data.toString())

            const connection = connections.get(clientId)
            if (!connection) {
                return
            }

            logger.debug(`Received message: ${JSON.stringify(message)}`)

            switch (message.type) {
                case MultiplayerMessageType.SetUser:
                    // Clear timeout - user identified!
                    if (setUserTimeout) {
                        clearTimeout(setUserTimeout)
                        setUserTimeout = null
                    }

                    // Only clients of the exact same version as the server can connect : the
                    // game mutations may differ between versions.
                    if (rejectVersionMismatch(webSocket, message.version)) {
                        break
                    }

                    disposeReplacedConnection(await handleSetUser(connection, message))

                    // A cron-job could call the cleanup periodically.
                    // For now, just clean on every user connection.
                    cleanupOldGames()

                    break

                case MultiplayerMessageType.JoinRoom:
                    await handleJoinRoom(connection, message)
                    break

                case MultiplayerMessageType.LeaveRoom:
                    await handleLeaveRoom(connection)
                    break

                case MultiplayerMessageType.Deck:
                    await handleDeck(connection, message)
                    break

                case MultiplayerMessageType.RollSeating:
                    await handleRollSeating(connection, message)
                    break

                case MultiplayerMessageType.SetupGame:
                    await handleSetupGame(connection, message)
                    break

                case MultiplayerMessageType.NewTable:
                    await handleNewTable(connection)
                    break

                case MultiplayerMessageType.GameMutation:
                    await handleGameMutation(connection, message)
                    break

                case MultiplayerMessageType.ShuffleCardRegion:
                    await handleShuffleCardRegion(connection, message)
                    break
                case MultiplayerMessageType.RandomResultRequest:
                    await handleRandomResultRequest(connection, message)
                    break
                case MultiplayerMessageType.RequestResync:
                    handleRequestResync(connection)
                    break

                case MultiplayerMessageType.Chat:
                    handleChat(connection, message)
                    break

                default:
                    sendError(
                        webSocket,
                        msg('serverError.unknownMessage', {
                            type: String((message as { type: unknown }).type),
                        }),
                    )
            }
        } catch (error) {
            reportError(error)
            // For the client, an unknown room means it is not in one
            sendError(
                webSocket,
                error instanceof RoomNotFound ?
                    msg('serverError.notInRoom')
                :   errorMessageOf(error),
            )
        }
    })

    /**
     * Handle client disconnection
     */
    webSocket.on('close', () => {
        if (setUserTimeout) {
            clearTimeout(setUserTimeout)
        }

        const connection = connections.get(clientId)
        if (connection) {
            handleDisconnect(connection)
        }
        connections.delete(clientId)
    })

    /**
     * Handle errors
     */
    webSocket.on('error', error => {
        captureException(error)
    })
})

/**
 * Handle server errors
 */
wsServer.on('error', error => {
    captureException(error)
})

/**
 * Heartbeat: periodically ping every client. A client that did not pong since
 * the previous tick is considered dead and terminated. This keeps live
 * connections warm (avoiding idle-timeout disconnects at the reverse proxy)
 * and cleans up sockets that dropped without a proper close.
 */
let heartbeatInterval: ReturnType<typeof setInterval> | null = null

function startHeartbeat() {
    heartbeatInterval = setInterval(() => {
        for (const connection of connections.values()) {
            if (!connection.isAlive) {
                logger.info(`Terminating unresponsive client ${connection.clientId}`)
                handleDisconnect(connection)
                connection.webSocket.terminate()
                connections.delete(connection.clientId)
                continue
            }

            connection.isAlive = false
            try {
                connection.webSocket.ping()
            } catch {}
        }
    }, HEARTBEAT_INTERVAL_MS)

    heartbeatInterval.unref() // Don't keep the process alive just for the heartbeat
}

/**
 * Drop a stale connection whose user reconnected from elsewhere.
 * Its room membership is released now, so its late 'close' event cannot affect the new connection.
 */
function disposeReplacedConnection(oldConnection: ConnectionInfo | undefined) {
    if (!oldConnection) {
        return
    }
    logger.info(`Replacing stale connection ${oldConnection.clientId}`)
    leaveRoom(oldConnection)
    oldConnection.roomId = null
    oldConnection.permId = ''
    try {
        oldConnection.webSocket.close(4000, 'Replaced by a new connection')
    } catch {}
}

/**
 * Refuse a client that does not run the server's version : tell it why, then close.
 * Closing with an application close code, after the message, is the only way the browser
 * can read the reason : an HTTP rejection during the handshake is opaque to it.
 * Returns true when the client was refused.
 */
function rejectVersionMismatch(webSocket: WebSocket, clientVersion: string | undefined): boolean {
    const comparison = compareVersions(clientVersion, CURRENT_VERSION)
    if (comparison == 0) {
        return false
    }

    const clientOutdated = comparison < 0
    logger.info(
        `Rejected connection : client version ${clientVersion ?? 'unknown'}, ` +
            `server version ${CURRENT_VERSION}`,
    )

    const message: ScsVersionMismatchMessage = {
        type: MultiplayerMessageType.VersionMismatch,
        reason: clientOutdated ? 'clientOutdated' : 'serverOutdated',
        serverVersion: CURRENT_VERSION,
    }
    send(webSocket, message)
    try {
        webSocket.close(
            clientOutdated ? SCS_CLOSE_CLIENT_OUTDATED : SCS_CLOSE_SERVER_OUTDATED,
            clientOutdated ? 'Client outdated' : 'Server outdated',
        )
    } catch {}
    return true
}

/**
 * Handle player disconnection
 */
export function handleDisconnect(connection: ConnectionInfo) {
    const user = getUser(connection.permId)
    leaveRoom(connection)
    // A newer connection may have replaced this one under the same permId: leave it alone.
    if (user && getUserConnection(user.permId) === connection) {
        removeUser(user.permId)
    }
    logger.info(`Player ${user?.name} disconnected`)
}

/**
 * Utility: Send message to a client
 */
export function send(webSocket: WebSocket, message: ScsServerMessage) {
    if (webSocket.readyState === WebSocket.OPEN) {
        webSocket.send(JSON.stringify(message))
    }
}

/**
 * Utility: Send error to a client. It does not report anything : to refuse a client, use
 * sendRefusal(), and report an exception caught with reportError().
 */
export function sendError(webSocket: WebSocket, error: Message) {
    const message: ErrorMessage = {
        type: MultiplayerMessageType.Error,
        error,
    }
    send(webSocket, message)
}

/**
 * Utility: Refuse a client request, explaining why, and report the refusal
 */
export function sendRefusal(webSocket: WebSocket, error: Message) {
    reportRefusal(error)
    sendError(webSocket, error)
}

/**
 * Start listening
 */
export function startWsServer() {
    server.listen(PORT)
    startHeartbeat()
    logger.info(`WebSocket server listening on port ${PORT}`)
}

/**
 * Graceful shutdown
 */
export async function stopWsServer() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval)
        heartbeatInterval = null
    }

    await new Promise<void>((resolve, reject) => {
        wsServer.close(err => {
            if (err) reject(err)
            else {
                logger.info(`Websocket server closed`)
                resolve()
            }
        })
    })
}
