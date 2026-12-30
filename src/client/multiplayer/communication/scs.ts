import { t, translate } from '@/client/i18n/index.ts'
import * as logging from '@/client/logging.ts'
import {
    CommunicationMode,
    EMPTY_SEATING,
    ErrorMessage,
    GameMutationMessage,
    GameRoom,
    MultiplayerMessageType,
    RoomId,
    ScsGameStateMessage,
    ScsLaunchGameMessage,
    ScsMutationRejectedMessage,
    ScsRandomResultRequestMessage,
    ScsShuffleCardRegionMessage,
    ScsStatus,
    ScsVersionMismatchMessage,
    VersioningTarget,
} from '@/shared/types/multiplayer.ts'
import { Key } from '@/client/multiplayer/encryption.ts'
import { getScsClient, MessageHandler } from '@/client/gateway/realtime.ts'
import { ChatMessage } from '@/shared/types/history.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { ensureGameRoom, receiveLaunchGame } from '@/client/multiplayer/room.ts'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import { Communication } from '@/client/multiplayer/communication/index.ts'
import { AnyCardRegion, CardOid } from '@/shared/types/model.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { applyGameResync, ensureClock, receiveRejectedMutation } from '@/client/multiplayer/sync.ts'
import { useCoreStore } from '@/client/store/core.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { waitUntil } from '@/shared/utils.ts'
import { getSeatingCandidates } from '@/shared/multiplayer/roles.ts'
import router, { ROUTES } from '@/client/ui/router.ts'

interface ScsCommunication extends Communication {
    announce(): void
    handleDisconnect(): void
    setUser(): void
}

/**
 * SCS Game Sync
 */

// The host sent SetupGame, and waits for the server's answer : LaunchGame, or an error
let launchPending = false

export function onReceiveServerError(message: ErrorMessage) {
    // The server refused something a client should not normally ask for. The title only holds
    // the id, so Sentry groups the refusals by cause.
    logging.captureMessage(`Server refusal received : ${message.error.id}`, 'warning')

    cancelPendingLaunch()
    useBusStore().alertError(t('alerts.scsError', { detail: translate(message.error) }))
}

/**
 * The launch was optimistic ( see launchGame ) : when the server answers with an error before
 * the game starts, the room is not started after all, and the host can try again.
 */
function cancelPendingLaunch() {
    if (!launchPending) {
        return
    }
    launchPending = false

    const gameRoom = useMultiplayerStore().currentGameRoom
    if (gameRoom && !useCoreStore().gameIsStarted) {
        gameRoom.isStarted = false
    }
}

// The server only talks to clients of its own version, and closes right after this message.
export function onReceiveVersionMismatch(message: ScsVersionMismatchMessage) {
    const multiplayer = useMultiplayerStore()

    if (message.reason == 'clientOutdated') {
        // No point in retrying : the server will refuse us until we reload.
        multiplayer.scsStatus = ScsStatus.Outdated
        getScsClient().stopReconnecting()
        useBusStore().updateRequired = true
    } else {
        // The server is the one lagging behind : the connection is retried automatically.
        multiplayer.scsStatus = ScsStatus.Updating
    }
}

export async function onReceiveMutationRejected(message: ScsMutationRejectedMessage) {
    const gameRoom = ensureGameRoom()
    if (!gameRoom.isStarted) {
        return
    }
    await receiveRejectedMutation(message)
}

export async function onReceiveGameSync(message: ScsGameStateMessage) {
    const gameRoom = ensureGameRoom()
    // Cannot receive sync state if the game is not started
    if (!gameRoom.isStarted) {
        return
    }
    await applyGameResync(message)
}

/**
 * Send shuffle request to server
 */
export async function sendShuffleRequest(cardRegion: AnyCardRegion, cardsOid?: CardOid[]) {
    const core = useCoreStore()
    const players = usePlayersStore()
    const multiplayer = useMultiplayerStore()

    if (!players.selfPlayer) {
        throw new Error('Cannot shuffle without a self player defined')
    }

    const versioningId = `${VersioningTarget.Shuffle}-${cardRegion.oid}`
    const clock = ensureClock(versioningId)
    const version = clock.version
    version[core.userProfile.permanentId] = clock.get(core.userProfile.permanentId) + 1
    const message: ScsShuffleCardRegionMessage = {
        type: MultiplayerMessageType.ShuffleCardRegion,
        cardRegionOid: cardRegion.oid,
        cardsOid,
        globalVersion: multiplayer.globalClock,
        version,
    }
    getScsClient().send(message)
}

/**
 * Send random result request to server (coin flip or d6 roll)
 */
export function sendRandomResultRequest(randomType: 'coin' | 'd6') {
    const multiplayer = useMultiplayerStore()

    const message: ScsRandomResultRequestMessage = {
        type: MultiplayerMessageType.RandomResultRequest,
        randomType,
        globalVersion: multiplayer.globalClock,
    }
    getScsClient().send(message)
}

/**
 * Implementation of Communication through SCS
 */

let currentRoomId: RoomId | null = null
let currentKey: Key | undefined = undefined

export const scsCommunication: ScsCommunication = {
    // Send our identity to the server
    announce() {
        scsCommunication.setUser()

        // When reconnecting to the server after an unexpected disconnect
        if (currentRoomId) {
            scsCommunication.joinRoom(currentRoomId, currentKey)
            scsCommunication.sendDeck()
        }
    },

    handleDisconnect() {
        // The answer to a launch would be lost : do not wait for it
        launchPending = false

        // If we're still in game and disconnected after 2 seconds, show an alert
        setTimeout(async () => {
            const multiplayer = useMultiplayerStore()
            if (
                multiplayer.scsStatus == ScsStatus.Disconnected &&
                // Show alerts only when currently in a SCS Game
                router.currentRoute.value.name == ROUTES.Game &&
                multiplayer.currentGameRoom?.communication == CommunicationMode.SCS
            ) {
                useBusStore().alertError(t('alerts.scsConnectionLost'))

                await waitUntil(() => multiplayer.scsStatus == ScsStatus.Connected, 300)
                useBusStore().alertSuccess(t('alerts.scsRestored'))
            }
        }, 2000)
    },

    setUser() {
        const multiplayer = useMultiplayerStore()

        getScsClient().send({
            type: MultiplayerMessageType.SetUser,
            permId: multiplayer.selfUser.permId,
            name: multiplayer.selfUser.name,
            isReady: multiplayer.selfUser.isReady,
            version: multiplayer.selfUser.version,
            secret: useCoreStore().userProfile.secret ?? '',
        })
    },

    async joinRoom(roomId: RoomId, key?: Key) {
        currentRoomId = roomId
        currentKey = key

        // While the socket is not open, announce() joins the room once it opens. Sending now
        // would buffer the message, flushed right after announce() : joining the room twice.
        const scsClient = getScsClient()
        if (!scsClient.isOpen()) {
            return
        }

        const multiplayer = useMultiplayerStore()
        scsClient.send({
            type: MultiplayerMessageType.JoinRoom,
            roomId,
            passwordHash: key?.hash ?? '',
            savedGameId: multiplayer.restoringSavedGame?.gameId,
        })
    },

    async leaveRoom() {
        getScsClient().send({ type: MultiplayerMessageType.LeaveRoom })
        currentRoomId = null
        launchPending = false
    },

    isInRoom() {
        return currentRoomId !== null
    },

    async subscribe<T>(messageType: MultiplayerMessageType, handler: MessageHandler<T>) {
        getScsClient().on(messageType, handler)
    },

    async sendDeck() {
        const multiplayer = useMultiplayerStore()
        if (!multiplayer.selfDeck) {
            return
        }
        getScsClient().send({
            type: MultiplayerMessageType.Deck,
            permId: multiplayer.selfUser.permId,
            deckList: multiplayer.selfDeck,
        })
    },

    rollSeating() {
        const gameRoom = ensureGameRoom()
        // The server only knows connected websockets, not seatings : tell it who the
        // players are, so it doesn't seat judges and spectators.
        getScsClient().send({
            type: MultiplayerMessageType.RollSeating,
            candidates: getSeatingCandidates(gameRoom),
        })
    },

    async launchGame(gameRoom: GameRoom) {
        const multiplayer = useMultiplayerStore()
        // The server only tracks connected websockets, so hand it the roles and the seating.
        // They are frozen from now on, the server needs the roles to know who is a judge, and
        // the seating because seats are picked without it.
        getScsClient().send({
            type: MultiplayerMessageType.SetupGame,
            roles: gameRoom.roles,
            seating: gameRoom.seating ?? EMPTY_SEATING,
            isFreeTable: gameRoom.isFreeTable,
        })
        // Optimistic : the room is started from now on, which also refuses a second launch.
        // If the server refuses the launch, onReceiveServerError reverts it.
        gameRoom.isStarted = true
        launchPending = true
        multiplayer.restoringSavedGame = null
    },

    async onReceiveLaunchGame(message: ScsLaunchGameMessage) {
        // An error may have reverted the launch in the meantime : the server has the last word
        if (launchPending) {
            launchPending = false
            ensureGameRoom().isStarted = true
        }
        await receiveLaunchGame(message.serializedGame)
    },

    async startNewTable() {
        getScsClient().send({ type: MultiplayerMessageType.NewTable })
    },

    async broadcastGameMutation(message: GameMutationMessage) {
        getScsClient().send({
            type: MultiplayerMessageType.GameMutation,
            ...message,
        })
    },

    async sendChat(message: ChatMessage) {
        // Echo locally for instant feedback ( no server round-trip lag ). The server
        // rebroadcasts to the room but excludes us, so this does not duplicate.
        useHistoryStore().addChatMessage(message)
        // Send only the text : the server sets the authoritative author.
        getScsClient().send({
            type: MultiplayerMessageType.Chat,
            text: message.text,
        })
    },

    async requestResyncGameState() {
        getScsClient().send({ type: MultiplayerMessageType.RequestResync })
    },
}
