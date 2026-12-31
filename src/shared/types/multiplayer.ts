import {
    GameMutationId,
    GameMutationName,
    GameMutationParams,
} from '@/shared/state/gameMutations.ts'
import { AvatarId, DeckList } from '@/shared/types/gateway.ts'
import { Message } from '@/shared/i18n/message.ts'
import { Player } from '@/shared/model/Player.ts'
import { CardRegion } from '@/shared/model/CardRegion.ts'
import { KnownCards } from '@/shared/types/state.ts'
import { Card } from '@/shared/model/Card.ts'
import { ChatMessage } from '@/shared/types/history.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { GameId, ObjectId, PlayerOid } from '@/shared/types/model.ts'

/**
 * Types for user matching
 */

export type PermanentId = string
export type RoomId = string

export type User = {
    permId: PermanentId // The permanentId of the User
    name: string
    avatarId: AvatarId | null
    isReady: boolean
    // The app version the user runs. Missing for clients from before it was announced,
    // which are considered outdated.
    version?: string
}

export type UserDecks = Record<PermanentId, DeckList>

export enum CommunicationMode {
    Ably = 'Ably', // Direct messaging through Ably
    SCS = 'SCS', // Websockets through SCS
}

export enum ScsStatus {
    Connecting = 'Connecting',
    Disconnecting = 'Disconnecting',
    Connected = 'Connected',
    Disconnected = 'Disconnected',
    // The server refused us : this client is older than the server, and must reload.
    Outdated = 'Outdated',
    // The server is older than this client, it is being updated. We keep retrying.
    Updating = 'Updating',
}
export const EMPTY_SEATING = 'EMPTY_SEATING'
export type Seating = PermanentId[] | typeof EMPTY_SEATING

// Where a user sits in a game room, before the game starts.
export enum RoomRole {
    Player = 'Player',
    Judge = 'Judge',
    Spectator = 'Spectator',
}

export type RoomRoles = Record<PermanentId, RoomRole>

export type GameRoom = {
    id: RoomId
    name: string
    hostId: PermanentId
    communication: CommunicationMode
    isStarted: boolean
    isSavedGame: boolean
    hasPassword: boolean
    passwordHash: string
    isCasual: boolean // Casual play shows hints/aids ; competitive hides them for stricter sanctionned play
    allowSpectators: boolean
    isFreeTable: boolean
    // Room roles : permId -> role. One entry per user, so the three roles are mutually
    // exclusive by construction ( a user can't be in two roles, nor listed twice ), and a
    // role move is a single-key write that merges instead of clobbering. See roles.ts.
    roles: RoomRoles
    competingPlayers: PermanentId[] // Non-ousted players, in the order of the turn
    seating?: Seating // permanentId in the order of the seating
    // Client timestamp (ms) set once at creation. The room is written to rtdb ( and thus
    // becomes visible to pruneGameRooms ) before its creator's Ably presence enter resolves,
    // so pruneGameRooms uses this to give a freshly created room a grace period instead of
    // reading it as empty.
    createdAt: number
}

// The settings the host can still change once the room is created, until the game starts
export type RoomSettings = Pick<GameRoom, 'isCasual' | 'isFreeTable' | 'allowSpectators'>

/**
 * Game State Sync
 */

export enum MutationSyncMode {
    Ordered = 'Ordered', // Must apply in order
    Merge = 'Merge', // Always apply all mutations to merge them
    Exclusive = 'Exclusive', // Cannot happen concurrently, only one Player is allowed to do it
}

export type Tick = number

// Versioning with Lamport Clock
export type LamportClockVersion = {
    tick: Tick
    permId: PermanentId
}

// Versioning with Lamport Clock
export type VectorClockVersion = Record<PermanentId, Tick>

// Identify target of mutations that must be synced
export type VersioningId = string

export enum VersioningTarget {
    Turn = 'Turn',
    TurnPhase = 'TurnPhase',
    TheEdge = 'TheEdge',
    Marker = 'Marker',
    Card = 'Card',
    Reveal = 'Reveal',
    Shuffle = 'Shuffle',
    TargetDeclaration = 'TargetDeclaration',
    Scale = 'Scale',
    Separator = 'Separator',
    Timer = 'Timer',
    WidgetPosition = 'WidgetPosition',
    TheEdgeWidgetPosition = 'TheEdgeWidgetPosition',
    TakeControl = 'TakeControl',
    TakeRegionControl = 'TakeRegionControl',
}

/**
 * Serialization
 */

export type JsonValue =
    | null
    | string
    | number
    | boolean
    | JsonValue[]
    | { [key: string]: JsonValue }

export type Serialized<T> = JsonValue & {
    [K in keyof T]: T[K] extends Date ? string
    : // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    T[K] extends Function ? never
    : T[K] extends object ? Serialized<T[K]>
    : T[K]
}

export type SerializedPlayer = Serialized<Player>
export type SerializedCard = Serialized<Card>
export type SerializedCardRegion = Serialized<CardRegion<Card>>

type GameStateKey = keyof GameState
export type SerializedGameState = {
    cards: Record<string, SerializedCard>
    staleCards: Record<string, SerializedCard>
    players: Record<string, SerializedPlayer>
} & { [K in Exclude<GameStateKey, 'cards' | 'staleCards' | 'players'>]: JsonValue }

export type SerializedGameMutation = {
    gameId: GameId // gameId
    name: GameMutationName // name
    timestamp: string // timestamp
    params: Serialized<GameMutationParams> // params
    authorOid: string // authorOid
    previousState: Serialized<GameMutationParams> // previousState
    cancelsMutationId?: GameMutationId // cancelsMutationId
}

// Here we use a compressed representation of the GameMutation class, to save space.
// It's really not readable, but it works.
export type PackedGameMutation = {
    g: GameId // gameId
    n: GameMutationName // name
    t: string // timestamp
    p: Serialized<GameMutationParams> // params
    a: string // authorOid
    s: Serialized<GameMutationParams> // previousState
    c?: GameMutationId // cancelsMutationId
}

// An Id inside the string pool
export type InternId = string
// An object whose keys and string values has been interned into the string pool to save space
export type InternedObject = Record<InternId, unknown>

// An even more compressed representation of GameMutation, with a string pool,
// for storage in history archive.
export type InternedGameMutation = {
    g: InternId // gameId  as string index in stringPool
    n: InternId // name as string index in stringPool
    t: string // timestamp
    p: InternedObject // params
    a: InternId // authorOid as string index in stringPool
    s: InternedObject // previousState
    c?: GameMutationId // cancelsMutationId
}

// Same compression strategy than for InternedGameMutation
export type InternedLogEntry = {
    t: InternId // text as string index in stringPool
    i: string // timestamp
    a: InternId // authorName as string index in stringPool
    r: InternId // authorColorRgba as string index in stringPool
    p?: InternedObject // playerVision
    c?: JsonValue // card
    m?: GameMutationId // mutationId
    k?: InternId // mutationName as string index in stringPool
    u?: number // turnNumber
    h?: number // turnPhaseIndex
    w?: PlayerOid // activePlayerOid
    x?: GameMutationId // cancelsMutationId
    f?: true // resolvesConflict
    e?: InternId // message, as a json string index in stringPool
    d?: InternId // details, as a json string index in stringPool
    // group key as string index in stringPool, group amount, 1 for a toggle
    g?: [InternId, number] | [InternId, number, 1]
    o?: [GameMutationId, 0 | 1] // fold : the entry folded into, 1 when silent
}

// Use a more compact InternedGameMutation, instead of SerializedGameMutation
export type PackedMutationHistoryEntry = {
    i: GameMutationId // id
    c: boolean // isIgnoredForCancel
    u: boolean // isUserCancellable
    g: InternedGameMutation //internedGameMutation
}

export type SerializedChatMessage = Serialized<ChatMessage>

export type SerializedHistory = {
    stringPool: string[]
    logEntries: InternedLogEntry[]
    gameMutations: PackedMutationHistoryEntry[]
    archive?: string
}

export type SerializedGame = {
    version: number
    gameState: SerializedGameState
    history: SerializedHistory
}

export type SerializedMultiplayerGame = SerializedGame & {
    globalVersion: LamportClockVersion
    objectClocks: Record<VersioningId, VectorClockVersion>
    mutationVersions: Record<GameMutationId, VectorClockVersion>
}

/**
 * Messaging ( through ably OR SCS )
 */

export enum MultiplayerMessageType {
    SetUser = 'SetUser',

    JoinRoom = 'JoinRoom',
    LeaveRoom = 'LeaveRoom',

    Deck = 'Deck',

    RollSeating = 'RollSeating',
    PickSeat = 'PickSeat',
    LeaveSeat = 'LeaveSeat',

    SetupGame = 'SetupGame',
    LaunchGame = 'LaunchGame',
    NewTable = 'NewTable', // End the current game, and send everyone back to the game room

    MutationRejected = 'MutationRejected',
    GameMutation = 'GameMutation',
    ShuffleCardRegion = 'ShuffleCardRegion',
    RandomResultRequest = 'RandomResultRequest',
    RequestResync = 'RequestResync',
    GameState = 'GameState', // Send a whole game state

    Chat = 'Chat',

    Error = 'Error',
    VersionMismatch = 'VersionMismatch', // The server refuses a client of another version
}

// WebSocket close codes sent by the server along a VersionMismatch message
export const SCS_CLOSE_CLIENT_OUTDATED = 4001
export const SCS_CLOSE_SERVER_OUTDATED = 4002

export type DeckMessage = {
    permId: PermanentId
    deckList: DeckList // Full deck or card counts (SCS-to-client)
}

export type PickSeatMessage = {
    permId: PermanentId
    position: number
}

export type LeaveSeatMessage = {
    permId: PermanentId
}

export type GameMutationMessage = {
    gameMutation: PackedGameMutation
    gameMutationId: GameMutationId
    globalVersion: LamportClockVersion // Always needed
    version?: VectorClockVersion // Only needed for Ordered mutations
    knownCards?: KnownCards // Sent by the server in SCS mode
}

export type ErrorMessage = {
    type: MultiplayerMessageType.Error
    // Language-neutral : the client translates it
    error: Message
}

/**
 * Ably
 */

export type AblyLaunchGameMessage = {
    gameStateId: string
}

export type AblyRequestResyncMessage = {
    syncChannelName: string
}

export type AblyGameStateMessage = {
    gameStateId: string
    hash: number
}

export type AblyNewTableMessage = Record<string, never>

export type AblyMessage =
    | DeckMessage
    | AblyLaunchGameMessage
    | AblyNewTableMessage
    | PickSeatMessage
    | LeaveSeatMessage
    | GameMutationMessage
    | AblyRequestResyncMessage
    | AblyGameStateMessage
    | SerializedChatMessage

/**
 * SCS
 */

// Client → Server messages
export type SetUserMessage = {
    type: MultiplayerMessageType.SetUser
    permId: PermanentId
    name: string
    isReady: boolean
    secret: string // Private to the client, proves ownership of the permId
    version?: string // The app version of the client. Missing means a client too old to announce it.
}

export type ScsDeckMessage = DeckMessage & {
    type: MultiplayerMessageType.Deck
}

export type JoinRoomMessage = {
    type: MultiplayerMessageType.JoinRoom
    roomId: RoomId
    passwordHash: string
    savedGameId?: GameId
}

export type LeaveRoomMessage = {
    type: MultiplayerMessageType.LeaveRoom
}

export type RollSeatingMessage = {
    type: MultiplayerMessageType.RollSeating
    // Validated server-side against room.players.
    candidates: PermanentId[]
}

export type ScsSetupGameMessage = {
    type: MultiplayerMessageType.SetupGame
    // The roles, as held by the host. Seats are frozen once the game is started,
    // so this launch-time map stays true for the whole game.
    roles: RoomRoles
    // The seating, rolled or picked, as displayed in the room. Seats are picked between
    // clients, so the server only learns about them here. The host could tamper with it, but
    // the players would notice that the table is not the one they agreed on.
    // Ignored when relaunching a saved game.
    seating: Seating
    // Ignored when relaunching a saved game : its own gameState already carries
    // the mode it was created with.
    isFreeTable: boolean
}

// Client → server : ask to end the game. Server → client : the game has been ended.
export type ScsNewTableMessage = {
    type: MultiplayerMessageType.NewTable
}

export type ScsGameMutationMessage = GameMutationMessage & {
    type: MultiplayerMessageType.GameMutation
}

export type ScsShuffleCardRegionMessage = {
    type: MultiplayerMessageType.ShuffleCardRegion
    cardRegionOid: ObjectId
    // Shuffle only these cards, among their own positions
    cardsOid?: ObjectId[]
    globalVersion: LamportClockVersion
    version: VectorClockVersion
}

export type ScsRandomResultRequestMessage = {
    type: MultiplayerMessageType.RandomResultRequest
    randomType: 'coin' | 'd6'
    globalVersion: LamportClockVersion
}

export type ScsRequestResyncMessage = {
    type: MultiplayerMessageType.RequestResync
}

// The client only sends the text : the server sets the author ( anti-impersonation )
// and the timestamp.
export type ScsSendChatMessage = {
    type: MultiplayerMessageType.Chat
    text: string
}

export type ScsClientMessage =
    | SetUserMessage
    | ScsDeckMessage
    | JoinRoomMessage
    | LeaveRoomMessage
    | RollSeatingMessage
    | ScsSetupGameMessage
    | ScsNewTableMessage
    | ScsGameMutationMessage
    | ScsShuffleCardRegionMessage
    | ScsRandomResultRequestMessage
    | ScsRequestResyncMessage
    | ScsSendChatMessage

// Server → Client messages
export type ScsRollSeatingMessage = {
    type: MultiplayerMessageType.RollSeating
    seating: PermanentId[]
}

export type ScsLaunchGameMessage = {
    type: MultiplayerMessageType.LaunchGame
    serializedGame: SerializedMultiplayerGame
}

export type ScsGameStateMessage = {
    type: MultiplayerMessageType.GameState
    serializedGame: SerializedMultiplayerGame
    hash: number
}

export type ScsMutationRejectedMessage = {
    type: MultiplayerMessageType.MutationRejected
    gameMutationId: GameMutationId
    // The object this mutation was versioning, and the server's authoritative clock for it.
    // The rejected client uses them to reconcile its own clock and converge (self-healing).
    versioningId: VersioningId
    version: VectorClockVersion
}

// Server → client chat : a flat, serialized chat message tagged with the type so the
// client dispatches it. Shaped so the shared chat handler ( which deserializes a
// SerializedChatMessage ) can read it directly, like ScsDeckMessage does for decks.
export type ScsChatMessage = {
    type: MultiplayerMessageType.Chat
    text: string
    timestamp: string // serialized Date
    authorName: string
    authorColorRgba?: string
}

// Server → client : the client's version is not the server's. The server closes the
// connection right after. `clientOutdated` : the client must reload.
// `serverOutdated` : the server is not updated yet, the client should retry later.
export type ScsVersionMismatchMessage = {
    type: MultiplayerMessageType.VersionMismatch
    reason: 'clientOutdated' | 'serverOutdated'
    serverVersion: string
}

export type ScsServerMessage =
    | ScsVersionMismatchMessage
    | ScsDeckMessage
    | ScsRollSeatingMessage
    | ScsLaunchGameMessage
    | ScsNewTableMessage
    | ScsGameMutationMessage
    | ScsGameStateMessage
    | ScsMutationRejectedMessage
    | ScsChatMessage
    | ErrorMessage
