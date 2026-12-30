import { defineStore } from 'pinia'
import { useCoreStore } from '@/client/store/core.ts'
import {
    EMPTY_SEATING,
    GameRoom,
    PermanentId,
    RoomId,
    RoomRole,
    ScsStatus,
    User,
    UserDecks,
    VectorClockVersion,
    VersioningId,
} from '@/shared/types/multiplayer.ts'
import {
    applyRoomRole,
    electRoomWriter,
    getRoomPermIds,
    getRoomRole,
    releaseRoomRole,
} from '@/shared/multiplayer/roles.ts'
import { LamportClock, VectorClock } from '@/shared/multiplayer/clock.ts'
import { GameMutationId } from '@/shared/state/gameMutations.ts'
import { fetchAvatar } from '@/client/gateway/user.ts'
import { AvatarId, DeckList } from '@/shared/types/gateway.ts'
import { MutationHistoryEntry } from '@/shared/types/history.ts'
import { DbSavedGame } from '@/client/gateway/db.ts'
import { compareVersions, newestVersion } from '@/shared/multiplayer/version.ts'
import { CURRENT_VERSION } from '@/shared/version.mjs'

function getRoomUsers(
    gameRoom: GameRoom | undefined,
    users: Record<PermanentId, User>,
    role?: RoomRole,
): User[] {
    if (!gameRoom) {
        return []
    }
    return getRoomPermIds(gameRoom, role)
        .map(permId => users[permId])
        .filter(u => u)
}

export const useMultiplayerStore = defineStore('multiplayer', {
    state: () => ({
        /**
         *  Lobby / Room connection
         */

        // SCS server connection status
        scsStatus: ScsStatus.Connecting,

        // id ==> User
        users: {} as Record<PermanentId, User>,

        // permIds present in the current room channel's presence. Kept apart from `users`
        // ( lobby-wide ) so host-presence and writer election track who is really in the
        // room, not the churn-prone lobby presence.
        roomMembers: new Set<PermanentId>(),

        // Fetched from firebase. avatarId  => encoded image data
        avatars: {} as Record<AvatarId, string>,

        // Known decklists of users in the room
        userDecks: {} as UserDecks,

        // RoomId ==> GameRoom
        gameRooms: {} as Record<RoomId, GameRoom>,

        // The id of the current game room we're connected at
        currentGameRoomId: null as RoomId | null,

        // Fallback in case the room is deleted in the lobby,
        // but the user is still playing
        currentGameRoomFallback: null as GameRoom | null,

        selfIsReady: false,

        // Set while the game screen is left for the game room of a new table : unlike any
        // other way out of the game, we stay connected to the lobby and to the room.
        isReturningToRoom: false,

        password: '',

        // The saved game being restored (cleared after the game is launched)
        restoringSavedGame: null as DbSavedGame | null,

        /**
         *  Game state synchronization
         */

        // Global Lamport to resolve whole state resync
        globalClock: new LamportClock(useCoreStore().userProfile.permanentId),

        // Per-object Vector Clock Versions
        objectClocks: {} as Record<VersioningId, VectorClock>,

        // Per-mutation Vector Clock Versions, GameMutationId -> Version
        mutationVersions: {} as Record<GameMutationId, VectorClockVersion>,

        // Maintains a map of recent ordered mutations per versioningId that could potentially
        // conflict with incoming mutations. This avoids scanning the entire history.
        conflictWindows: {} as Record<VersioningId, MutationHistoryEntry[]>,
    }),
    getters: {
        selfUser: (state): User => {
            const core = useCoreStore()
            return {
                permId: core.userProfile.permanentId,
                name: core.userProfile.playerName,
                avatarId: core.userProfile.avatarFirebaseId,
                isReady: state.selfIsReady,
                version: CURRENT_VERSION,
            }
        },

        // Newest version among the users actually in the room ( room presence ).
        // Judges and spectators count too : they receive the game mutations like anybody.
        newestRoomVersion(state): string | undefined {
            return newestVersion([...state.roomMembers].map(permId => state.users[permId]?.version))
        },

        // Room members older than the newest version in the room. They must reload.
        outdatedRoomUsers(state): User[] {
            const newest = this.newestRoomVersion
            return [...state.roomMembers]
                .map(permId => state.users[permId])
                .filter(user => user && compareVersions(user.version, newest) < 0)
        },

        selfDeck: (): DeckList | null => {
            return useCoreStore().selfDeck?.cards ?? null
        },

        hasJoinedLobby: (state): boolean => useCoreStore().userProfile.permanentId in state.users,

        gameRoomNames(state): string[] {
            return Object.values(state.gameRooms).map(room => room.name)
        },

        currentGameRoom(state): GameRoom | undefined {
            const gameRoom =
                state.currentGameRoomId ? state.gameRooms[state.currentGameRoomId] : undefined
            return gameRoom ?? state.currentGameRoomFallback ?? undefined
        },

        // Is the room still live in RTDB, or are we just running on a snapshot ?
        isLiveRoom(): boolean {
            return !!this.currentGameRoomId && this.currentGameRoomId in this.gameRooms
        },

        // The single client responsible for room writes that no individual owner makes,
        // e.g. persisting a departed user's role release, and for the host-only actions
        // ( seating, launching the game ). The host while it is present, else the lowest
        // permId still in the room, so every client independently agrees on exactly one
        // writer instead of all of them racing to write.
        roomWriterId(): PermanentId | null {
            const gameRoom = this.currentGameRoom
            if (!gameRoom) {
                return null
            }
            return electRoomWriter(gameRoom.hostId, this.roomMembers)
        },
        selfIsRoomWriter(): boolean {
            return this.roomWriterId == this.selfUser.permId
        },
        playerUsers(): User[] {
            return getRoomUsers(this.currentGameRoom, this.users, RoomRole.Player)
        },
        judgeUsers(): User[] {
            return getRoomUsers(this.currentGameRoom, this.users, RoomRole.Judge)
        },
        spectatorUsers(): User[] {
            return getRoomUsers(this.currentGameRoom, this.users, RoomRole.Spectator)
        },
        selfRoomRole(): RoomRole | null {
            const gameRoom = this.currentGameRoom
            return gameRoom ? getRoomRole(gameRoom, this.selfUser.permId) : null
        },
        selfIsPlayer(): boolean {
            return this.selfRoomRole == RoomRole.Player
        },
        selfIsJudge(): boolean {
            return this.selfRoomRole == RoomRole.Judge
        },
        sortedPlayerUsers(): User[] {
            if (!this.currentGameRoom) return []
            return this.playerUsers.toSorted((u1, u2) => u1.name.localeCompare(u2.name))
        },
        seatedPlayerUsers(): User[] {
            if (
                !this.currentGameRoom ||
                !this.isSeatingReady ||
                !this.currentGameRoom.seating ||
                this.currentGameRoom.seating == EMPTY_SEATING
            ) {
                return []
            }
            return this.currentGameRoom.seating.map(permId => this.users[permId]).filter(u => u)
        },

        areAllPlayerUsersReady(): boolean {
            const gameRoom = this.currentGameRoom
            if (!gameRoom) {
                return false
            }
            if (gameRoom.isSavedGame && gameRoom.competingPlayers) {
                // For saved games, only competing players need to be ready
                return gameRoom.competingPlayers.every(permId => {
                    const user = this.users[permId]
                    return user?.isReady ?? false
                })
            }
            // every() is true on an empty array : an empty table is never ready,
            // else we would roll a seating with no player in it.
            return (
                this.playerUsers.length > 0 &&
                this.playerUsers.every(user => user.isReady && this.userDecks[user.permId])
            )
        },

        missingSavedGamePlayers(): boolean {
            const gameRoom = this.currentGameRoom
            if (!gameRoom) {
                return true
            }
            if (!gameRoom.isSavedGame || !gameRoom.competingPlayers) {
                return false
            }

            // Check that all competing players have joined the room
            const playerPermIds = this.playerUsers.map(user => user.permId)
            return !gameRoom.competingPlayers.every(permId => playerPermIds.includes(permId))
        },

        isSeatingReady(): boolean {
            const gameRoom = this.currentGameRoom
            if (!gameRoom || !gameRoom.seating || gameRoom.seating == EMPTY_SEATING) {
                return false
            }

            const seatingPermIds = [...gameRoom.seating].sort()
            const gameRoomPermIds = this.playerUsers.map(user => user.permId).sort()
            return seatingPermIds.join('') == gameRoomPermIds.join('')
        },

        isRoomReady(): boolean {
            return (
                this.areAllPlayerUsersReady &&
                this.isSeatingReady &&
                this.outdatedRoomUsers.length == 0
            )
        },
    },
    actions: {
        upsertUser(user: User) {
            this.users[user.permId] = user
            fetchAvatar(user)
        },

        // Room channel presence : mirror enter / leave so writer election stays accurate.
        upsertRoomMember(permId: PermanentId) {
            this.roomMembers.add(permId)
        },
        removeRoomMember(permId: PermanentId) {
            this.roomMembers.delete(permId)
        },
        clearRoomMembers() {
            this.roomMembers.clear()
        },

        // Forget the decks known from a previous room : in SCS mode they only hold card
        // counts, which can't be used to set up an Ably game.
        resetUserDecks() {
            this.userDecks = this.selfDeck ? { [this.selfUser.permId]: this.selfDeck } : {}
        },

        upsertGameRoom(room: GameRoom) {
            this.gameRooms[room.id] = room
        },

        snapshotCurrentGameRoom() {
            if (this.currentGameRoom) {
                this.currentGameRoomFallback = { ...this.currentGameRoom }
            }
        },

        // Roles are mutually exclusive : always go through these two.
        setGameRoomRole(permId: PermanentId, role: RoomRole) {
            if (this.currentGameRoom) {
                applyRoomRole(this.currentGameRoom, permId, role)
            }
        },
        // A disconnecting user only gives up a player role : see releaseRoomRole.
        // Returns true when a player role was actually released, so the caller can decide
        // whether the release is worth persisting.
        releaseGameRoomRole(permId: PermanentId): boolean {
            return this.currentGameRoom ? releaseRoomRole(this.currentGameRoom, permId) : false
        },
    },
})
