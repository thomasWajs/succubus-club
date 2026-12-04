<template>
    <TopBar />

    <div class="lobby-container main-content">
        <div
            v-if="showReconnectSuggestion"
            class="reconnect-banner"
        >
            <span>{{ t('lobby.previousGameRunning') }}</span>
            <button
                class="reconnect-banner-btn"
                :disabled="isConnecting"
                @click="startConnectIntoGame(showReconnectSuggestion)"
            >
                <template v-if="isConnecting">
                    <span class="reconnect-spinner" />
                    {{ t('lobby.reconnecting') }}
                </template>
                <template v-else>{{ t('lobby.reconnect') }}</template>
            </button>
        </div>

        <div
            class="lobby-content"
            :class="{ 'has-banner': showReconnectSuggestion }"
        >
            <!-- Players Online Sidebar -->
            <div class="players-sidebar">
                <div class="players-panel">
                    <h3 class="panel-title">
                        {{
                            t('lobby.playersOnline', {
                                total: Object.keys(multiplayer.users).length,
                            })
                        }}
                    </h3>

                    <div class="player-list">
                        <div
                            v-for="user in Object.values(multiplayer.users)"
                            :key="user.permId"
                            class="player-item"
                        >
                            <div class="player-avatar">
                                <UserAvatar
                                    :avatar="
                                        user.avatarId ? multiplayer.avatars[user.avatarId] : null
                                    "
                                    :playerName="user.name"
                                    width="30px"
                                    height="30px"
                                    fontSize="14px"
                                />
                            </div>
                            <span class="player-name">{{ user.name }}</span>
                        </div>
                    </div>

                    <div
                        v-if="showDiscoveryMessage"
                        class="discovery-message"
                    >
                        <Icon name="waiting" /> {{ t('lobby.discovering') }}
                    </div>
                </div>
            </div>

            <!-- Available Rooms -->
            <div class="rooms-panel">
                <div class="rooms-header">
                    <h3 class="panel-title no-margin">
                        {{ t('lobby.rooms', { total: Object.keys(multiplayer.gameRooms).length }) }}
                    </h3>
                    <div
                        class="scs-status"
                        :class="{
                            'scs-connecting':
                                multiplayer.scsStatus === ScsStatus.Connecting ||
                                multiplayer.scsStatus === ScsStatus.Updating,
                            'scs-online': multiplayer.scsStatus === ScsStatus.Connected,
                            'scs-offline':
                                multiplayer.scsStatus === ScsStatus.Disconnected ||
                                multiplayer.scsStatus === ScsStatus.Outdated,
                        }"
                        :title="scsStatusTitle"
                    >
                        <span class="scs-indicator" />
                        <span class="scs-label">{{
                            t('lobby.scsStatus', { status: scsStatusLabel })
                        }}</span>
                    </div>
                </div>

                <!-- Room List -->
                <div class="room-list">
                    <div
                        v-if="Object.keys(multiplayer.gameRooms).length === 0"
                        class="no-rooms-message"
                    >
                        {{ t('lobby.noRooms') }}
                    </div>

                    <div
                        v-for="gameRoom of Object.values(multiplayer.gameRooms)"
                        :key="gameRoom.id"
                        class="room-item"
                        :class="{
                            'room-selected': multiplayer.currentGameRoomId === gameRoom.id,
                        }"
                    >
                        <div class="room-info">
                            <div class="room-info-left">
                                <span class="room-lock">
                                    <Icon
                                        v-if="gameRoom.hasPassword"
                                        name="locked"
                                        :title="t('lobby.passwordProtected')"
                                    />
                                </span>
                                <span class="room-setting-badge">
                                    {{
                                        t(gameRoom.isCasual ? 'lobby.casual' : 'lobby.competitive')
                                    }}
                                </span>
                                <span class="room-setting-badge">
                                    {{
                                        t(
                                            gameRoom.isFreeTable ? 'lobby.freeForm' : (
                                                'lobby.structured'
                                            ),
                                        )
                                    }}
                                </span>
                                <span class="room-setting-badge">
                                    {{
                                        t(
                                            gameRoom.communication === CommunicationMode.Ably ?
                                                'lobby.direct'
                                            :   'lobby.scs',
                                        )
                                    }}
                                </span>
                                <h4 class="room-name">{{ gameRoom.name }}</h4>
                            </div>
                            <div class="room-info-right">
                                <span
                                    v-if="gameRoom.isSavedGame && !gameRoom.isStarted"
                                    class="blue-secondary-badge"
                                >
                                    {{ t('lobby.savedGame') }}
                                </span>
                                <span
                                    v-if="gameRoom.isStarted"
                                    class="red-secondary-badge"
                                >
                                    {{ t('lobby.gameStarted') }}
                                </span>
                                <span class="player-count">
                                    {{
                                        t('lobby.playerCount', {
                                            count: getRoomPermIds(gameRoom, RoomRole.Player).length,
                                            max: 5,
                                        })
                                    }}
                                </span>
                                <div
                                    v-if="gameRoom.hasPassword"
                                    class="password-input-wrapper"
                                >
                                    <input
                                        v-model="roomPasswords[gameRoom.id]"
                                        type="text"
                                        class="room-password-input"
                                        :class="{
                                            'password-error-input': roomPasswordErrors[gameRoom.id],
                                        }"
                                        :placeholder="t('lobby.enterPasswordToJoin')"
                                        @click.stop
                                        @input="roomPasswordErrors[gameRoom.id] = false"
                                        @keydown.enter="onJoinGameRoom(gameRoom)"
                                    />
                                    <span
                                        v-if="roomPasswordErrors[gameRoom.id]"
                                        class="password-error"
                                    >
                                        {{ t('roomJoin.incorrectPassword') }}
                                    </span>
                                </div>
                                <button
                                    class="join-btn"
                                    @click="onJoinGameRoom(gameRoom)"
                                >
                                    {{ t('lobby.join') }}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Create Room -->
                <div
                    v-show="!multiplayer.currentGameRoom"
                    class="create-room-section"
                    :class="{ recreating: isRecreatingRoom }"
                >
                    <!-- Toggle: the form stays hidden until the player asks to create a room -->
                    <div
                        v-if="!showCreateRoomForm"
                        class="create-room-toggle"
                    >
                        <button
                            class="create-room-btn"
                            @click="showCreateRoomForm = true"
                        >
                            {{ t('lobby.createARoom') }}
                        </button>
                    </div>

                    <template v-else>
                        <div
                            v-if="isRecreatingRoom"
                            class="recreate-hint"
                        >
                            <Icon name="info" /> {{ t('lobby.recreateHint', { name: roomName }) }}
                        </div>

                        <!-- First Row: Room Name | Password  | Allow Spectators -->
                        <div class="create-room-row-1">
                            <input
                                v-model="roomName"
                                class="input-field room-name-input"
                                :disabled="!!multiplayer.currentGameRoom"
                                :placeholder="t('lobby.enterRoomName')"
                                @keydown.enter="onCreateGameRoom"
                            />
                            <input
                                ref="roomPasswordInput"
                                v-model="roomPassword"
                                type="text"
                                class="input-field room-password-input"
                                :disabled="!!multiplayer.currentGameRoom"
                                :placeholder="t('lobby.passwordOptional')"
                            />
                            <label class="checkbox-label">
                                <input
                                    v-model="allowSpectators"
                                    type="checkbox"
                                    :disabled="!!multiplayer.currentGameRoom"
                                />
                                <span>{{ t('lobby.allowSpectators') }}</span>
                            </label>
                        </div>

                        <!-- Second Row: Casu/Compet Toggle | Communication Toggle -->
                        <div class="create-room-row-2">
                            <ToggleSwitch
                                v-model="roomMode"
                                :disabled="!!multiplayer.currentGameRoom"
                                :options="roomModeOptions"
                            />
                            <ToggleSwitch
                                v-model="communicationMode"
                                :disabled="!!multiplayer.currentGameRoom"
                                :options="communicationOptions"
                            />
                        </div>

                        <!-- Third Row: Table Mode Toggle | Create Room Button -->
                        <div class="create-room-row-3">
                            <span class="table-mode-toggle-wrapper">
                                <ToggleSwitch
                                    v-model="tableMode"
                                    :disabled="!!multiplayer.currentGameRoom"
                                    :options="tableModeOptions"
                                />
                            </span>
                            <button
                                class="create-room-btn"
                                :disabled="!roomName.trim() || !!multiplayer.currentGameRoom"
                                @click="onCreateGameRoom"
                            >
                                {{ t('lobby.createRoom') }}
                            </button>
                        </div>
                    </template>
                </div>
            </div>

            <div class="lobby-chat">
                <LobbyChat
                    class="lobby-chat-panel"
                    :title="t('lobby.chatTitle')"
                    :language="activeLanguageName"
                    :messages="messages"
                    :cooldownMs="CHAT_SEND_COOLDOWN_MS"
                    show-date-separators
                    language-selector
                    @send="onSendLobbyChat"
                />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import { checkRoomPassword, connectIntoGame, joinGameRoom } from '@/client/multiplayer/room.ts'
import TopBar from '@/client/ui/components/TopBar.vue'
import { useCoreStore } from '@/client/store/core.ts'
import { CommunicationMode, GameRoom, RoomRole, ScsStatus } from '@/shared/types/multiplayer.ts'
import { getRoomPermIds } from '@/shared/multiplayer/roles.ts'
import UserAvatar from '@/client/ui/components/UserAvatar.vue'
import * as logging from '@/client/logging.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { createGameRoom } from '@/client/multiplayer/lobby.ts'
import LobbyChat from '@/client/ui/components/LobbyChat.vue'
import { CHAT_LANGUAGES } from '@/shared/const/languages.ts'
import { getTranslations } from '@/shared/availability/shareLabel.mjs'
import { useLanguagePreferenceStore } from '@/client/store/languagePreference.ts'
import {
    CHAT_SEND_COOLDOWN_MS,
    LobbyChatMessage,
    sendLobbyChat,
    subscribeLobbyChat,
    warmUpChatAuth,
} from '@/client/gateway/lobbyChat.ts'
import ToggleSwitch, { type ToggleOption } from '@/client/ui/components/ToggleSwitch.vue'
import { t, tWithError } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import Icon from '@/client/ui/components/Icon.vue'
import { NotInAGameRoom } from '@/client/types.ts'
import router, { ROUTES } from '@/client/ui/router.ts'

const core = useCoreStore()
const multiplayer = useMultiplayerStore()
const bus = useBusStore()
const languagePreference = useLanguagePreferenceStore()

/**
 *  SCS status pill
 */

const SCS_STATUS_LABELS: Record<ScsStatus, I18NMessageId> = {
    [ScsStatus.Connecting]: 'lobby.scsStatuses.connecting',
    [ScsStatus.Connected]: 'lobby.scsStatuses.online',
    [ScsStatus.Disconnecting]: 'lobby.scsStatuses.offline',
    [ScsStatus.Disconnected]: 'lobby.scsStatuses.offline',
    [ScsStatus.Outdated]: 'lobby.scsStatuses.outdated',
    [ScsStatus.Updating]: 'lobby.scsStatuses.updating',
}

const scsStatusLabel = computed(() => t(SCS_STATUS_LABELS[multiplayer.scsStatus]))

const scsStatusTitle = computed(() => {
    if (multiplayer.scsStatus === ScsStatus.Outdated) {
        return t('lobby.scsOutdatedTitle')
    }
    if (multiplayer.scsStatus === ScsStatus.Updating) {
        return t('lobby.scsUpdatingTitle')
    }
    return ''
})

/**
 *  Lobby chat. One append-only channel per official language, backed by RTDB and
 *  selected via the vertical tabs on the right. Only the active channel is
 *  subscribed : switching tabs re-subscribes and reloads that channel's history.
 *  The selected language is shared ( and persisted ) through the language
 *  preference store, so the player availability calendar stays in sync.
 */

const messages = ref<LobbyChatMessage[]>([])
let unsubscribeChat: (() => void) | null = null

const activeLanguageName = computed(() => {
    const language = CHAT_LANGUAGES.find(entry => entry.code === languagePreference.language)
    if (!language) {
        return ''
    }
    return `${getTranslations(languagePreference.language).language} : ${language.fullName}`
})

function subscribeToActiveLanguage() {
    unsubscribeChat?.()
    messages.value = []
    unsubscribeChat = subscribeLobbyChat(languagePreference.language, message => {
        messages.value.push(message)
    })
}

// Re-subscribe whenever the shared language preference changes.
watch(() => languagePreference.language, subscribeToActiveLanguage)

onMounted(() => {
    warmUpChatAuth()
    subscribeToActiveLanguage()
})

onUnmounted(() => {
    unsubscribeChat?.()
    unsubscribeChat = null
})

function onSendLobbyChat(text: string) {
    sendLobbyChat(languagePreference.language, multiplayer.selfUser.name, text)
}

// Move into the dedicated game room screen as soon as we have a room.
// createGameRoom/joinGameRoom set currentGameRoomId early ( before the slower
// network setup ), so this switches screens near-instantly instead of waiting
// for the whole join to resolve.
function enterGameRoomWhenReady() {
    const existing = multiplayer.currentGameRoomId
    if (existing) {
        router.push({ name: ROUTES.GameRoom, params: { roomId: existing } })
        return
    }
    const stop = watch(
        () => multiplayer.currentGameRoomId,
        roomId => {
            if (!roomId) {
                return
            }
            stop()
            router.push({ name: ROUTES.GameRoom, params: { roomId } })
        },
    )
    // Give up watching if the room never materialises ( e.g. a creation error )
    setTimeout(stop, 10000)
}

/**
 *  Reconnection notification
 */

const THREE_HOURS = 3 * 60 * 60 * 1000
const showReconnectSuggestion = computed(() => {
    if (
        core.userProfile.lastMultiGameDate &&
        +Date.now() - +core.userProfile.lastMultiGameDate < THREE_HOURS
    ) {
        const gameRoom = multiplayer.gameRooms[core.userProfile.lastMultiGameId]
        if (gameRoom && gameRoom.isStarted && !gameRoom.hasPassword) {
            return gameRoom
        }
    }
    return null
})

/**
 *  Discovery message timer
 */

const DISCOVERY_MESSAGE_DURATION = 8000
const showDiscoveryMessage = ref(false)

onMounted(() => {
    showDiscoveryMessage.value = true
    setTimeout(() => {
        showDiscoveryMessage.value = false
    }, DISCOVERY_MESSAGE_DURATION)
})

/**
 *  Game room creation / join
 */

const showCreateRoomForm = ref(false)
const roomName = ref('')
const roomPassword = ref('')
const roomPasswords = ref<{ [gameRoomId: string]: string }>({})
const roomPasswordErrors = ref<{ [gameRoomId: string]: boolean }>({})
const isCasual = ref(true)
const allowSpectators = ref(true)
const isFreeTable = ref(false)
const communicationMode = ref<CommunicationMode>(CommunicationMode.Ably)

// Sent here by the join screen of a room that no longer exists : offer to create it again,
// with the form highlighted and the caret on the next field.
const isRecreatingRoom = ref(false)
const roomPasswordInput = ref<HTMLInputElement | null>(null)

const nameToCreate = router.currentRoute.value.query.create
if (typeof nameToCreate === 'string' && nameToCreate.trim()) {
    showCreateRoomForm.value = true
    isRecreatingRoom.value = true
    roomName.value = nameToCreate.trim()
    router.replace({ name: ROUTES.Lobby }).catch(logging.captureException)
    onMounted(() => roomPasswordInput.value?.focus())
}

// The casual / competitive toggle is a string switch backed by the isCasual boolean.
const roomMode = computed({
    get: () => (isCasual.value ? 'casual' : 'competitive'),
    set: mode => {
        isCasual.value = mode === 'casual'
    },
})

const roomModeOptions = computed<ToggleOption[]>(() => [
    {
        value: 'casual',
        label: t('lobby.casual'),
        description: t('lobby.casualDescription'),
        tooltip: t('lobby.casualTooltip'),
    },
    {
        value: 'competitive',
        label: t('lobby.competitive'),
        description: t('lobby.competitiveDescription'),
        tooltip: t('lobby.competitiveTooltip'),
    },
])

const communicationOptions = computed<ToggleOption[]>(() => [
    {
        value: CommunicationMode.Ably,
        label: t('lobby.directConnection'),
        description: t('lobby.directDescription'),
        tooltip: t('lobby.directTooltip'),
    },
    {
        value: CommunicationMode.SCS,
        label: t('lobby.scsServer'),
        description: t('lobby.scsDescription'),
        tooltip: t('lobby.scsTooltip'),
    },
])

const tableModeOptions = computed<ToggleOption[]>(() => [
    {
        value: 'structured',
        label: t('lobby.structured'),
        description: t('lobby.structuredDescription'),
        tooltip: t('lobby.structuredTooltip'),
    },
    {
        value: 'free',
        label: t('lobby.freeFormTable'),
        description: t('lobby.freeFormDescription'),
        tooltip: t('lobby.freeFormTooltip'),
    },
])

// The structured / free table toggle is a string switch backed by the isFreeTable boolean.
const tableMode = computed({
    get: () => (isFreeTable.value ? 'free' : 'structured'),
    set: mode => {
        isFreeTable.value = mode === 'free'
    },
})

function onCreateGameRoom() {
    const cleanedRoomName = roomName.value.trim()
    if (!cleanedRoomName) {
        return
    }

    isRecreatingRoom.value = false
    enterGameRoomWhenReady()
    createGameRoom(
        cleanedRoomName,
        roomPassword.value,
        communicationMode.value,
        isCasual.value,
        allowSpectators.value,
        isFreeTable.value,
    )
    roomName.value = ''
    roomPassword.value = ''
}

async function onJoinGameRoom(gameRoom: GameRoom) {
    if (gameRoom.hasPassword) {
        const password = roomPasswords.value[gameRoom.id] || ''
        const key = await checkRoomPassword(gameRoom, password)
        if (!key) {
            roomPasswordErrors.value[gameRoom.id] = true
            return
        }
        roomPasswordErrors.value[gameRoom.id] = false
        enterGameRoomWhenReady()
        joinGameRoom(gameRoom, key)
    } else {
        enterGameRoomWhenReady()
        joinGameRoom(gameRoom)
    }
}

/**
 *  Reconnection with feedback
 */

const isConnecting = ref(false)

async function startConnectIntoGame(gameRoom?: any) {
    isConnecting.value = true
    try {
        await connectIntoGame(gameRoom)
    } catch (error) {
        bus.alertError(tWithError('lobby.reconnectError', error))
        if (!(error instanceof NotInAGameRoom)) {
            logging.captureException(error)
        }
    } finally {
        isConnecting.value = false
    }
}

/**
 *  Fast Track
 */

// Activate this during dev to fast-track into a multiplayer game
if (import.meta.env.VITE_FAST_TRACK_MULTIPLAYER) {
    const devRoom = 'dev_room'
    setTimeout(async () => {
        enterGameRoomWhenReady()
        if (Object.keys(multiplayer.gameRooms).length === 0) {
            await createGameRoom(devRoom, '', CommunicationMode.Ably, true, true, true)
        } else {
            await joinGameRoom(multiplayer.gameRooms[devRoom])
        }
    }, 1000)
}
</script>

<style lang="scss" scoped>
.lobby-container {
    background: black;
}

/**
 *  Reconnect Banner
 */

.reconnect-banner {
    @include flex-center;
    background: $dark-blood;
    padding: 1rem;
    text-align: center;
    gap: 1rem;
    border-bottom: 1px solid $ash-grey;

    .reconnect-banner-btn {
        @include button-grey;
        padding: 0.5rem 1rem;
    }
}

/**
 *  Main content
 */

.lobby-content {
    @include screen-page;
    display: grid;
    grid-template-columns: 300px 1fr;
    // The players / rooms row sizes to its content ( so the room list stays
    // visible ), and the lobby chat takes the remaining space underneath. The grid
    // is bounded to the viewport so the panels scroll internally instead of pushing
    // the page ( and the chat input ) below the fold.
    grid-template-rows: auto minmax(200px, 1fr);
    grid-template-areas:
        'players-sidebar rooms-section'
        'lobby-chat lobby-chat';
    padding: 1.5rem 1.5rem 0;
    height: calc(100vh - $topbar-height - 1.5rem);
    min-height: unset;
    overflow: hidden;

    &.has-banner {
        height: calc(100vh - $topbar-height - 5.5rem);
    }
}

.lobby-chat {
    grid-area: lobby-chat;
    display: flex;
    min-height: 0;
    overflow: hidden;
}

.lobby-chat-panel {
    flex: 1;
    min-width: 0;
}

.panel-title {
    @include serif-heading(1.25rem);
    margin: 0 0 1rem 0;

    &.no-margin {
        margin: 0;
    }
}

/**
 *  Players Panel
 */

// The wrapper takes the grid area but holds no in-flow content, so it never
// contributes to the row height : the row is sized by .rooms-panel alone.
// .players-panel is then stretched to that resolved height and scrolls inside.
.players-sidebar {
    grid-area: players-sidebar;
    position: relative;
}

.players-panel {
    @include panel;
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    overflow: hidden;
    display: flex;
    flex-direction: column;
}

.player-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    overflow-y: auto;
    flex: 1;
}

.discovery-message {
    @include inline-message;

    background: rgba($light-teal, 1);
    animation: fadeInOut 8s ease-in-out forwards;
}

@keyframes fadeInOut {
    0% {
        opacity: 0;
    }
    10%,
    90% {
        opacity: 1;
    }
    100% {
        opacity: 0;
    }
}

.player-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0;
    border-radius: 0.25rem;
    transition: all 0.3s ease;
    border: 1px solid transparent;

    /*
    &:hover {
        background: linear-gradient(90deg, rgba(white, 0.02) 0%, rgba(white, 0.05) 100%);
        border-color: $bone-grey;
    }
     */
}

.player-name {
    font-size: 0.9rem;
    color: $pearl-grey;
    font-family: $font-serif;
}

/**
 *  Rooms Panel
 */

.rooms-panel {
    @include panel;
    grid-area: rooms-section;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    // Pin the panel to its "create form open" height so the panel ( and the chat
    // below it ) keep a constant size. Opening the form then eats into the room
    // list via its flex sizing, instead of growing the panel and shrinking the chat.
    height: 400px;
    min-height: 0; // Allow the panel to shrink so the room list scrolls internally
}

.rooms-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
}

.scs-status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
    padding: 0.4rem 0.8rem;

    .scs-indicator {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        transition: all 0.3s ease;
    }

    .scs-label {
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }

    &.scs-connecting {
        background: rgba($status-amber, 0.1);
        color: $silver-grey;

        .scs-indicator {
            background: $status-amber;
            animation: pulse 1.5s ease-in-out infinite;
        }
    }

    &.scs-online {
        background: rgba($light-teal, 0.15);
        color: $silver-grey;

        .scs-indicator {
            background: $lighter-teal;
        }
    }

    &.scs-offline {
        background: rgba($crimson-red, 0.1);
        color: $silver-grey;

        .scs-indicator {
            background: $crimson-red;
        }
    }
}

@keyframes pulse {
    0%,
    100% {
        opacity: 1;
    }
    50% {
        opacity: 0.5;
    }
}

.refresh-btn {
    @include button-dark-grey;
    padding: 0.5rem;
    font-size: 1rem;

    &:hover {
        transform: rotate(90deg);
    }
}

.room-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    overflow-y: auto;
    // Take whatever height the pinned panel leaves after the header and the
    // create-room section. Collapsed create form => taller list ; open form =>
    // the list shrinks ( down to ~4 rows ) to make room, and scrolls internally.
    flex: 1;
    min-height: 0;
}

.room-item {
    @include list-item;

    &.room-selected {
        border-color: $mist-grey;
        @include active-gradient;
    }
}

.room-info {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 1rem;
}

.room-info-left {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.25rem;

    // Always there, empty without a password : the badges line up across the rooms
    .room-lock {
        font-size: 1rem;
        color: $warm-coral;
        display: flex;
        align-items: center;
        width: 1.1rem;
        margin-right: 0.25rem;
    }

    .room-setting-badge {
        @include teal-badge;
        padding: 0.25rem 0.5rem;
    }

    .room-name {
        margin: 0 0 0 0.5rem;
        font-size: 1.1rem;
        font-weight: 400;
        font-family: $font-serif;
        line-height: 1.2;
    }
}
.room-info-right {
    display: flex;
    align-items: center;
    gap: 1rem;

    .password-input-wrapper {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        position: relative;
    }

    .room-password-input {
        @include input-base;
        font-size: 0.85rem;
        padding: 0.4rem 0.6rem;
        width: 180px;

        &.password-error-input {
            background: $burgundy-red;
            border-color: $rose-red;
        }
    }

    .password-error {
        font-size: 0.75rem;
        color: $rose-red;
        background: $burgundy-red;
        position: absolute;
        top: 100%;
        left: 0;
        white-space: nowrap;
        padding: 0.25rem;
    }

    .player-count {
        font-size: 0.8rem;
        color: $silver-grey;
        font-weight: 500;
    }

    .game-started-badge,
    .saved-game-badge {
        @include secondary-badge;
    }

    .join-btn {
        @include button-dark-grey;
        padding: 0.5rem 0.75rem;
    }
}

.create-room-section {
    border-top: 1px solid $bone-grey;
    padding-top: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    // Keep the form at its natural height ; the room list ( flex ) absorbs the
    // difference so the overall panel height stays constant.
    flex-shrink: 0;

    // Recreating a room from a dead join link : draw the eye to the pre-filled form
    &.recreating {
        padding: 0.75rem;
        border: 1px solid $royal-purple;
        background: rgba($shadow-purple, 0.25);
        animation: recreate-attention 1s ease-in-out 3;

        .create-room-btn:not(:disabled) {
            animation: recreate-button-pulse 1.5s ease-in-out infinite;
        }
    }
}

.recreate-hint {
    display: flex;
    align-items: center;
    gap: 0.4em;
    color: $pearl-grey;
    font-style: italic;
}

@keyframes recreate-attention {
    0%,
    100% {
        border-color: $royal-purple;
        background: rgba($shadow-purple, 0.25);
    }
    50% {
        border-color: $neon-purple;
        background: rgba($royal-purple, 0.35);
    }
}

@keyframes recreate-button-pulse {
    0%,
    100% {
        filter: brightness(100%);
    }
    50% {
        filter: brightness(150%);
    }
}

.create-room-row-1 {
    display: flex;
    gap: 1rem;
    align-items: center;

    .room-name-input {
        flex: 1;
        min-width: 200px;
    }

    .room-password-input {
        flex: 1;
        min-width: 180px;
    }
}

.create-room-row-2 {
    display: flex;
    width: 100%;
    justify-content: space-between;

    .toggle-switch-container {
        width: 400px;
    }
}

.create-room-row-3 {
    display: flex;
    width: 100%;
    justify-content: space-between;

    .toggle-switch-container {
        width: 400px;
    }
}

.table-mode-toggle-wrapper {
    display: flex;
    align-items: flex-start;

    .new-badge {
        @include new-badge;
        position: relative;
        top: 37px;
        right: 27px;
    }
}

.create-room-toggle {
    display: flex;
    justify-content: center;
}

.create-room-btn {
    @include button-purple;
}

.no-rooms-message {
    @include hero-message;
}
</style>
