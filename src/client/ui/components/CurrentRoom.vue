<template>
    <!-- Current Game Room -->
    <template v-if="multiplayer.currentGameRoom">
        <div class="current-room-panel">
            <div class="current-room-header">
                <div class="room-header-left">
                    <span class="teal-badge">
                        {{
                            t(
                                multiplayer.currentGameRoom.isCasual ?
                                    'lobby.casual'
                                :   'lobby.competitive',
                            )
                        }}
                    </span>
                    <!-- The table mode of a saved game comes from its game state, not from the room -->
                    <span
                        v-if="!isSavedGame"
                        class="teal-badge"
                    >
                        {{
                            t(
                                multiplayer.currentGameRoom.isFreeTable ?
                                    'lobby.freeForm'
                                :   'lobby.structured',
                            )
                        }}
                    </span>
                    <span class="teal-badge">
                        {{
                            t(
                                (
                                    multiplayer.currentGameRoom.communication ===
                                        CommunicationMode.Ably
                                ) ?
                                    'lobby.direct'
                                :   'lobby.scs',
                            )
                        }}
                    </span>
                    <span
                        v-if="isSavedGame"
                        class="saved-game-badge"
                    >
                        {{ t('lobby.savedGame') }}
                    </span>
                    <span
                        v-if="multiplayer.judgeUsers.length > 0"
                        class="judge-badge"
                    >
                        {{ t('room.judgeCount', { count: multiplayer.judgeUsers.length }) }}
                    </span>
                    <span
                        v-if="multiplayer.spectatorUsers.length > 0"
                        class="spectator-badge"
                    >
                        {{ t('room.watching', { total: multiplayer.spectatorUsers.length }) }}
                    </span>
                    <h3 class="panel-title">
                        {{
                            t('room.title', {
                                name: multiplayer.currentGameRoom.name,
                                total: multiplayer.playerUsers.length,
                                max: MAX_PLAYERS,
                            })
                        }}
                        <button
                            v-if="canEditRoomSettings"
                            class="room-settings-btn"
                            :class="{ active: isRoomSettingsOpen }"
                            :title="t('room.settings')"
                            :aria-label="t('room.settings')"
                            :aria-expanded="isRoomSettingsOpen"
                            @click="isRoomSettingsOpen = !isRoomSettingsOpen"
                        >
                            <Icon name="preferences" />
                        </button>
                    </h3>
                </div>

                <!-- Unseated Players (shown during pick seating mode) -->
                <div
                    v-if="isPickSeatingMode"
                    class="unseated-players"
                >
                    <span class="unseated-label">{{ t('room.waitingToPick') }}</span>
                    <div class="unseated-list">
                        <div
                            v-for="user in unseatedUsers"
                            :key="user.permId"
                            class="unseated-player"
                        >
                            <UserAvatar
                                :avatar="user.avatarId ? multiplayer.avatars[user.avatarId] : null"
                                :playerName="user.name"
                                width="30px"
                                height="30px"
                                fontSize="14px"
                            />
                            <span class="unseated-player-name">{{ user.name }}</span>
                        </div>
                    </div>
                </div>

                <span
                    v-if="isSavedGame && !multiplayer.currentGameRoom.isStarted"
                    class="saved-game-message"
                >
                    <Icon name="save" /> {{ t('room.savedGameMessage') }}
                </span>

                <span
                    v-else-if="multiplayer.isSeatingReady && !isPickSeatingMode"
                    class="seating-rolled-message"
                >
                    <Icon name="success" /> {{ t('room.allSeated') }}
                </span>

                <button
                    class="leave-btn"
                    @click="onLeaveRoom()"
                >
                    {{ t('room.leave') }}
                </button>
            </div>

            <!-- Room settings : the host can change them until the game starts -->
            <div
                v-if="canEditRoomSettings && isRoomSettingsOpen"
                class="room-settings"
            >
                <ToggleSwitch
                    v-model="roomMode"
                    compact
                    :disabled="isStartingGame"
                    :options="roomModeOptions"
                />
                <ToggleSwitch
                    v-if="!isSavedGame"
                    v-model="tableMode"
                    compact
                    :disabled="isStartingGame"
                    :options="tableModeOptions"
                />
                <label class="checkbox-label">
                    <input
                        v-model="allowSpectators"
                        type="checkbox"
                        :disabled="isStartingGame"
                    />
                    <span>{{ t('lobby.allowSpectators') }}</span>
                </label>
            </div>

            <div class="invite-link">
                <span class="invite-label">{{ t('room.inviteLink') }}</span>
                <input
                    class="input-field invite-url"
                    :value="joinUrl"
                    readonly
                    @focus="selectInviteUrl"
                />
                <button
                    class="invite-copy-btn"
                    @click="copyJoinUrl(joinUrl)"
                >
                    {{ t(joinUrlCopied ? 'common.copied' : 'common.copyLink') }}
                </button>
                <span
                    v-if="multiplayer.currentGameRoom.hasPassword"
                    class="invite-hint"
                >
                    <Icon name="locked" /> {{ t('room.passwordAsked') }}
                </span>
            </div>

            <div class="room-body">
                <!-- Pick Seating Mode -->
                <div
                    v-if="isPickSeatingMode"
                    class="room-players pick-seating"
                >
                    <!-- Seat at the start (if there are seated players) -->
                    <div
                        v-if="seatedUsers.length > 0 && multiplayer.selfIsPlayer && !isSelfSeated"
                        class="available-seat"
                        @click="pickSeat(0)"
                    >
                        <Icon
                            class="seat-icon"
                            name="seat"
                        />
                        <div class="seat-label">{{ t('room.pick') }}</div>
                    </div>

                    <template
                        v-for="(user, index) in seatedUsers"
                        :key="user.permId"
                    >
                        <!-- Seated player -->
                        <div class="room-player seated">
                            <div class="player-avatar">
                                <UserAvatar
                                    :class="getUserStatusClass(user)"
                                    :avatar="
                                        user.avatarId ? multiplayer.avatars[user.avatarId] : null
                                    "
                                    :playerName="user.name"
                                    width="60px"
                                    height="60px"
                                    fontSize="1.5rem"
                                />
                            </div>
                            <div class="player-details">
                                <span class="player-name">{{ user.name }}</span>
                                <span
                                    v-if="isUserOutdated(user)"
                                    class="outdated-badge"
                                    :title="getOutdatedTitle(user)"
                                >
                                    <Icon name="warning" /> {{ t('room.outdated') }}
                                </span>
                                <button
                                    v-if="
                                        user.permId === multiplayer.selfUser.permId &&
                                        multiplayer.areAllPlayerUsersReady
                                    "
                                    class="leave-seat-btn"
                                    @click="leaveSeat()"
                                >
                                    {{ t('room.leaveSeat') }}
                                </button>
                            </div>
                        </div>

                        <!-- Available seat between or at the end -->
                        <div
                            v-if="multiplayer.selfIsPlayer && !isSelfSeated"
                            class="available-seat"
                            @click="pickSeat(index + 1)"
                        >
                            <Icon
                                class="seat-icon"
                                name="seat"
                            />
                            <div class="seat-label">{{ t('room.pick') }}</div>
                        </div>
                    </template>

                    <!-- First seat (if no one is seated yet) -->
                    <div
                        v-if="seatedUsers.length === 0 && multiplayer.selfIsPlayer && !isSelfSeated"
                        class="available-seat first-seat"
                        @click="pickSeat(0)"
                    >
                        <Icon
                            class="seat-icon"
                            name="seat"
                        />
                        <div class="seat-label">{{ t('room.pickFirstSeat') }}</div>
                    </div>
                </div>

                <!-- Normal Mode (not pick seating) -->
                <div
                    v-else
                    class="room-players"
                >
                    <template
                        v-for="(user, index) in orderedUsers"
                        :key="user.permId"
                    >
                        <div class="room-player">
                            <div class="player-avatar">
                                <UserAvatar
                                    :class="getUserStatusClass(user)"
                                    :avatar="
                                        user.avatarId ? multiplayer.avatars[user.avatarId] : null
                                    "
                                    :playerName="user.name"
                                    width="60px"
                                    height="60px"
                                    fontSize="1.5rem"
                                />
                            </div>
                            <div class="player-details">
                                <span class="player-name">{{ user.name }}</span>
                                <span
                                    v-if="isUserOutdated(user)"
                                    class="outdated-badge"
                                    :title="getOutdatedTitle(user)"
                                >
                                    <Icon name="warning" /> {{ t('room.outdated') }}
                                </span>
                                <span
                                    v-if="!multiplayer.currentGameRoom.isStarted"
                                    class="player-status-text"
                                    :class="getUserStatusClass(user)"
                                >
                                    {{ getUserStatusText(user) }}
                                </span>
                                <div
                                    v-if="getDeckWarnings(user).length > 0"
                                    class="deck-warnings"
                                >
                                    <span
                                        v-for="(warning, idx) in getDeckWarnings(user)"
                                        :key="idx"
                                        class="deck-warning"
                                    >
                                        <Icon name="warning" /> {{ translate(warning) }}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <!-- Attack Arrow - only show if seating is rolled and not the last player -->
                        <div
                            v-if="multiplayer.isSeatingReady && index < orderedUsers.length - 1"
                            class="attack-arrow"
                        >
                            <div class="arrow-head">→</div>
                            <div class="attack-label">{{ t('room.attacks') }}</div>
                        </div>

                        <!-- Special arrow from last player back to first (circular) -->
                        <div
                            v-if="
                                multiplayer.isSeatingReady &&
                                index === orderedUsers.length - 1 &&
                                orderedUsers.length > 1
                            "
                            class="attack-arrow circular"
                        >
                            <div class="circular-arrow">↩</div>
                            <div class="attack-label">{{ t('room.attacks') }}</div>
                        </div>
                    </template>
                </div>

                <!-- Move ourselves between the table, the judge seat and the sidelines. Sits at the right of the tiles. -->
                <div
                    v-if="canChangeRoomRole"
                    class="room-seat-picker"
                >
                    <span class="room-seat-title">{{ t('room.yourRole') }}</span>

                    <button
                        v-for="role in ROOM_ROLES"
                        :key="role"
                        class="room-seat-btn"
                        :class="{ active: multiplayer.selfRoomRole == role }"
                        :disabled="isRoomRoleDisabled(role)"
                        :title="getRoomRoleTitle(role)"
                        @click="changeRoomRole(role)"
                    >
                        {{ t(ROLE_LABELS[role]) }}
                    </button>
                </div>
            </div>

            <!-- Judges and Spectators : not at the table, no deck and no readiness -->
            <div
                v-if="multiplayer.judgeUsers.length > 0 || multiplayer.spectatorUsers.length > 0"
                class="room-side-roles"
            >
                <div
                    v-if="multiplayer.judgeUsers.length > 0"
                    class="side-seat-row"
                >
                    <span class="side-seat-label">{{ t('room.judges') }}</span>
                    <div class="side-seat-list">
                        <div
                            v-for="user in multiplayer.judgeUsers"
                            :key="user.permId"
                            class="side-seat judge"
                        >
                            <UserAvatar
                                :avatar="user.avatarId ? multiplayer.avatars[user.avatarId] : null"
                                :playerName="user.name"
                                width="30px"
                                height="30px"
                                fontSize="14px"
                            />
                            <span class="side-seat-name">{{ user.name }}</span>
                            <span
                                v-if="isUserOutdated(user)"
                                class="outdated-badge"
                                :title="getOutdatedTitle(user)"
                            >
                                <Icon name="warning" /> {{ t('room.outdated') }}
                            </span>
                        </div>
                    </div>
                </div>

                <div
                    v-if="multiplayer.spectatorUsers.length > 0"
                    class="side-seat-row"
                >
                    <span class="side-seat-label">{{ t('room.spectators') }}</span>
                    <div class="side-seat-list">
                        <div
                            v-for="user in multiplayer.spectatorUsers"
                            :key="user.permId"
                            class="side-seat"
                        >
                            <UserAvatar
                                :avatar="user.avatarId ? multiplayer.avatars[user.avatarId] : null"
                                :playerName="user.name"
                                width="30px"
                                height="30px"
                                fontSize="14px"
                            />
                            <span class="side-seat-name">{{ user.name }}</span>
                            <span
                                v-if="isUserOutdated(user)"
                                class="outdated-badge"
                                :title="getOutdatedTitle(user)"
                            >
                                <Icon name="warning" /> {{ t('room.outdated') }}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Game Controls -->
            <div class="game-controls">
                <!-- Left side of Game Controls -->
                <div class="game-controls-left">
                    <template v-if="multiplayer.currentGameRoom.isStarted">
                        <span class="game-started">{{ t('room.gameStarted') }}</span>
                    </template>

                    <template v-else>
                        <!-- Players need a deck and must get ready. Judges and spectators don't. -->
                        <template v-if="multiplayer.selfIsPlayer">
                            <button
                                v-if="!multiplayer.selfIsReady"
                                class="ready-btn"
                                :disabled="!isSavedGame && multiplayer.selfDeck == null"
                                :title="
                                    !isSavedGame && multiplayer.selfDeck == null ?
                                        t('room.selectDeckToReady')
                                    :   ''
                                "
                                @click="multiplayer.selfIsReady = true"
                            >
                                <Icon
                                    class="ready-icon"
                                    name="ready"
                                />
                                {{ t('room.imReady') }}
                            </button>
                            <button
                                v-else
                                class="unready-btn"
                                @click="multiplayer.selfIsReady = false"
                            >
                                <Icon
                                    class="unready-icon"
                                    name="unready"
                                />
                                {{ t('room.notReady') }}
                            </button>

                            <span
                                v-if="!isSavedGame && !core.selfDeck"
                                class="no-deck-message"
                            >
                                {{ t('room.selectDeckHint') }}
                            </span>
                        </template>

                        <div
                            v-else-if="multiplayer.selfIsJudge"
                            class="room-seat-message"
                        >
                            {{ t('room.youAreJudge') }}
                        </div>

                        <div
                            v-else
                            class="room-seat-message"
                        >
                            {{ t('room.youAreSpectator') }}
                        </div>
                    </template>
                </div>

                <!-- Right side of Game Controls -->
                <div class="game-controls-right">
                    <template
                        v-if="multiplayer.currentGameRoom.isStarted && !multiplayer.selfIsReady"
                    >
                        <div
                            v-if="!isPartOfGame && !multiplayer.currentGameRoom?.allowSpectators"
                            class="spectate-disallowed"
                        >
                            {{ t('room.spectatorsNotAllowed') }}
                        </div>

                        <button
                            v-else
                            class="connect-btn"
                            :disabled="isConnecting"
                            @click="startConnectIntoGame()"
                        >
                            <template v-if="isConnecting">
                                <span class="reconnect-spinner" />
                                {{ t('room.connecting') }}
                            </template>
                            <template v-else-if="isPartOfGame">
                                {{ t('room.reconnect') }}
                            </template>
                            <template v-else>{{ t('room.spectate') }}</template>
                        </button>
                    </template>

                    <template v-else>
                        <div
                            v-if="multiplayer.selfIsRoomWriter"
                            class="game-controls-right"
                        >
                            <div
                                v-if="multiplayer.outdatedRoomUsers.length > 0"
                                class="outdated-message"
                            >
                                <Icon name="warning" />
                                {{
                                    t('room.cannotStartOutdated', {
                                        names: outdatedUserNames,
                                        count: multiplayer.outdatedRoomUsers.length,
                                    })
                                }}
                            </div>

                            <template v-if="!isSavedGame">
                                <div
                                    v-if="multiplayer.playerUsers.length == 0"
                                    class="wait-for-players"
                                >
                                    {{ t('room.noPlayers') }}
                                </div>

                                <template v-else>
                                    <button
                                        class="pick-seating-btn"
                                        :disabled="!multiplayer.areAllPlayerUsersReady"
                                        :title="
                                            !multiplayer.areAllPlayerUsersReady ?
                                                t('room.waitForReady')
                                            :   ''
                                        "
                                        @click="startPickSeating()"
                                    >
                                        {{ t('room.pickSeating') }}
                                    </button>

                                    <button
                                        class="roll-seating-btn"
                                        :disabled="!multiplayer.areAllPlayerUsersReady"
                                        :title="
                                            !multiplayer.areAllPlayerUsersReady ?
                                                t('room.waitForReady')
                                            :   ''
                                        "
                                        @click="rollSeating()"
                                    >
                                        {{ t('room.rollSeating') }}
                                    </button>
                                </template>
                            </template>

                            <div
                                v-if="multiplayer.missingSavedGamePlayers"
                                class="wait-for-players"
                            >
                                {{ t('room.waitingSavedPlayers') }}
                            </div>

                            <button
                                v-else
                                class="start-game-btn"
                                :disabled="!multiplayer.isRoomReady || isStartingGame"
                                :title="
                                    multiplayer.outdatedRoomUsers.length > 0 ?
                                        t('room.someOutdated')
                                    : !multiplayer.areAllPlayerUsersReady ? t('room.waitForReady')
                                    : !multiplayer.isSeatingReady ? t('room.pickOrRoll')
                                    : ''
                                "
                                @click="tryLaunchGame()"
                            >
                                <template v-if="isStartingGame">
                                    <span class="reconnect-spinner" />
                                    {{ t('room.starting') }}
                                </template>
                                <template v-else>{{ t('room.startGame') }}</template>
                            </button>
                        </div>
                        <div
                            v-else
                            class="host-message"
                        >
                            {{ t('room.hostMessage') }}
                        </div>
                    </template>
                </div>
            </div>
        </div>

        <LobbyChat
            v-if="activeChatTab === 'room'"
            key="room-chat"
            class="room-chat-section"
            :messages="history.logEntries"
            :disabled="isRoomChatDisabled"
            :disabledMessage="t('room.chatDisabled')"
            @send="onSendRoomChat"
        >
            <template #title>
                <div class="chat-tabs">
                    <button
                        v-for="tab in chatTabs"
                        :key="tab.id"
                        class="chat-tab"
                        :class="{ 'chat-tab-active': activeChatTab === tab.id }"
                        @click="activeChatTab = tab.id"
                    >
                        {{ t(tab.titleId) }}
                        <span
                            v-if="unreadCounts[tab.id] > 0"
                            class="chat-tab-badge"
                        >
                            {{ unreadCounts[tab.id] }}
                        </span>
                    </button>
                </div>
            </template>
        </LobbyChat>

        <LobbyChat
            v-else
            key="lobby-chat"
            class="room-chat-section"
            :language="activeLanguageName"
            :messages="lobbyChatMessages"
            :cooldownMs="CHAT_SEND_COOLDOWN_MS"
            show-date-separators
            language-selector
            @send="onSendLobbyChat"
        >
            <template #title>
                <div class="chat-tabs">
                    <button
                        v-for="tab in chatTabs"
                        :key="tab.id"
                        class="chat-tab"
                        :class="{ 'chat-tab-active': activeChatTab === tab.id }"
                        @click="activeChatTab = tab.id"
                    >
                        {{ t(tab.titleId) }}
                        <span
                            v-if="unreadCounts[tab.id] > 0"
                            class="chat-tab-badge"
                        >
                            {{ unreadCounts[tab.id] }}
                        </span>
                    </button>
                </div>
            </template>
        </LobbyChat>
    </template>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import {
    buildJoinUrl,
    connectIntoGame,
    launchGame,
    leaveSeat,
    pickSeat,
    rollSeating,
    sendChat,
    setSelfRoomRole,
    startPickSeating,
    updateRoomSettings,
} from '@/client/multiplayer/room.ts'
import router, { ROUTES } from '@/client/ui/router.ts'
import { useCoreStore } from '@/client/store/core.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { CommunicationMode, EMPTY_SEATING, RoomRole, User } from '@/shared/types/multiplayer.ts'
import { isSeated, ROOM_ROLES } from '@/shared/multiplayer/roles.ts'
import UserAvatar from '@/client/ui/components/UserAvatar.vue'
import LobbyChat from '@/client/ui/components/LobbyChat.vue'
import Icon from '@/client/ui/components/Icon.vue'
import ToggleSwitch from '@/client/ui/components/ToggleSwitch.vue'
import * as logging from '@/client/logging.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { countCards } from '@/client/gateway/deck.ts'
import { MAX_LIB_SIZE, MAX_PLAYERS, MIN_CRYPT_SIZE, MIN_LIB_SIZE } from '@/shared/const/model.ts'
import { useLanguagePreferenceStore } from '@/client/store/languagePreference.ts'
import { CHAT_LANGUAGES } from '@/shared/const/languages.ts'
import { getTranslations } from '@/shared/availability/shareLabel.mjs'
import {
    CHAT_SEND_COOLDOWN_MS,
    LobbyChatMessage,
    sendLobbyChat,
    subscribeLobbyChat,
    warmUpChatAuth,
} from '@/client/gateway/lobbyChat.ts'
import { useCopyToClipboard } from '@/client/ui/composables/copyToClipboard.ts'
import { useRoomSettingOptions } from '@/client/ui/composables/roomSettingOptions.ts'
import { t, tWithError, translate } from '@/client/i18n/index.ts'
import { type Message, type MessageId, msg } from '@/shared/i18n/message.ts'

const core = useCoreStore()
const multiplayer = useMultiplayerStore()
const bus = useBusStore()
const history = useHistoryStore()
const languagePreference = useLanguagePreferenceStore()

// Navigate back to the lobby : the router guard leaves the game room for us.
function onLeaveRoom() {
    router.push({ name: ROUTES.Lobby })
}

/**
 *  Invite link
 */

const joinUrl = computed(() =>
    multiplayer.currentGameRoom ? buildJoinUrl(multiplayer.currentGameRoom) : '',
)
const { copied: joinUrlCopied, copy: copyJoinUrl } = useCopyToClipboard()

function selectInviteUrl(event: FocusEvent) {
    if (event.target instanceof HTMLInputElement) {
        event.target.select()
    }
}

/**
 *  Room / Lobby chat tabs. The room chat is the pre-game local channel for this room ;
 *  the lobby chat tab reuses the same per-language channel as the main lobby screen, so
 *  players can keep talking there without leaving the room.
 */

type ChatTabId = 'room' | 'lobby'

const chatTabs: { id: ChatTabId; titleId: MessageId }[] = [
    { id: 'room', titleId: 'room.chatTitle' },
    { id: 'lobby', titleId: 'lobby.chatTitle' },
]
const activeChatTab = ref<ChatTabId>('room')

// Unread-message counters, shown as a badge over the top-right corner of the inactive
// tab. The active tab is always considered read, so its counter stays at zero.
const unreadCounts = ref<Record<ChatTabId, number>>({ room: 0, lobby: 0 })

// Room chat baseline : how many entries were present the last time the tab was read.
// New entries beyond it accrue on the badge until the tab is opened.
let seenRoomCount = history.logEntries.length

watch(
    () => history.logEntries.length,
    length => {
        if (activeChatTab.value === 'room') {
            seenRoomCount = length
            return
        }
        unreadCounts.value.room = Math.max(0, length - seenRoomCount)
    },
)

// The lobby channel replays its history whenever it is (re)opened ( on mount and on
// each language switch ), so a length-based baseline would count those old messages as
// new. Instead we timestamp when the current channel was opened and only badge messages
// that arrive after it. Language switches happen from within the lobby tab, so the
// replayed history is naturally marked as read there.
const lobbyChannelOpenedAt = ref(0)

// Opening a tab clears its badge and marks its current messages as seen.
watch(activeChatTab, tab => {
    if (tab === 'room') {
        seenRoomCount = history.logEntries.length
        unreadCounts.value.room = 0
    } else {
        unreadCounts.value.lobby = 0
    }
})

const isRoomChatDisabled = computed(() => !!multiplayer.currentGameRoom?.isStarted)

function onSendRoomChat(text: string) {
    sendChat({
        text,
        timestamp: new Date(),
        authorName: multiplayer.selfUser.name,
    })
}

const lobbyChatMessages = ref<LobbyChatMessage[]>([])
let unsubscribeLobbyChat: (() => void) | null = null

const activeLanguageName = computed(() => {
    const language = CHAT_LANGUAGES.find(entry => entry.code === languagePreference.language)
    if (!language) {
        return ''
    }
    return `${getTranslations(languagePreference.language).language} : ${language.fullName}`
})

function subscribeToActiveLanguage() {
    unsubscribeLobbyChat?.()
    lobbyChatMessages.value = []
    lobbyChannelOpenedAt.value = Date.now()
    unsubscribeLobbyChat = subscribeLobbyChat(languagePreference.language, message => {
        lobbyChatMessages.value.push(message)
        // Only badge genuinely new messages ( not the replayed history ) while the
        // lobby tab is inactive.
        if (
            activeChatTab.value !== 'lobby' &&
            message.timestamp.getTime() >= lobbyChannelOpenedAt.value
        ) {
            unreadCounts.value.lobby += 1
        }
    })
}

watch(() => languagePreference.language, subscribeToActiveLanguage)

onMounted(() => {
    warmUpChatAuth()
    subscribeToActiveLanguage()
})

onUnmounted(() => {
    unsubscribeLobbyChat?.()
    unsubscribeLobbyChat = null
})

function onSendLobbyChat(text: string) {
    sendLobbyChat(languagePreference.language, multiplayer.selfUser.name, text)
}

const isSavedGame = computed(() => {
    return multiplayer.currentGameRoom?.isSavedGame
})

const isPickSeatingMode = computed(() => {
    if (!multiplayer.currentGameRoom?.seating) {
        return false
    }
    const actualSeatingCount = multiplayer.currentGameRoom.seating.length
    return (
        multiplayer.areAllPlayerUsersReady &&
        (multiplayer.currentGameRoom.seating == EMPTY_SEATING ||
            actualSeatingCount < multiplayer.playerUsers.length)
    )
})

const seatedUsers = computed<User[]>(() => {
    if (
        !multiplayer.currentGameRoom?.seating ||
        multiplayer.currentGameRoom?.seating == EMPTY_SEATING
    ) {
        return []
    }
    return multiplayer.currentGameRoom.seating
        .map(permId => multiplayer.users[permId])
        .filter(u => u)
})

const unseatedUsers = computed<User[]>(() => {
    if (!multiplayer.currentGameRoom) {
        return []
    }
    const seatedPermIds = multiplayer.currentGameRoom.seating || []
    return multiplayer.playerUsers.filter(user => !seatedPermIds.includes(user.permId))
})

const isSelfSeated = computed(() => {
    const gameRoom = multiplayer.currentGameRoom
    return gameRoom ? isSeated(gameRoom, multiplayer.selfUser.permId) : false
})

const orderedUsers = computed<User[]>(() => {
    return multiplayer.isSeatingReady ?
            multiplayer.seatedPlayerUsers
        :   multiplayer.sortedPlayerUsers
})

/**
 *  Room settings
 */

const { roomModeOptions, tableModeOptions } = useRoomSettingOptions()

const isRoomSettingsOpen = ref(false)

const canEditRoomSettings = computed(
    () => multiplayer.selfIsRoomWriter && !multiplayer.currentGameRoom?.isStarted,
)

const roomMode = computed({
    get: () => (multiplayer.currentGameRoom?.isCasual ? 'casual' : 'competitive'),
    set: mode => updateRoomSettings({ isCasual: mode === 'casual' }),
})

const tableMode = computed({
    get: () => (multiplayer.currentGameRoom?.isFreeTable ? 'free' : 'structured'),
    set: mode => updateRoomSettings({ isFreeTable: mode === 'free' }),
})

// Only closes the door to new spectators : the ones already in the room keep their role
const allowSpectators = computed({
    get: () => !!multiplayer.currentGameRoom?.allowSpectators,
    set: allowed => updateRoomSettings({ allowSpectators: allowed }),
})

/**
 *  Room roles
 */

// Seats are locked while the game runs, while picking seating ( moving out would reset
// our readiness and drop the whole room out of pick mode ), and on saved games, where
// every competing player must stay at the table.
const canChangeRoomRole = computed(() => {
    return !multiplayer.currentGameRoom?.isStarted && !isSavedGame.value && !isPickSeatingMode.value
})

function isRoomRoleDisabled(role: RoomRole) {
    if (multiplayer.selfRoomRole == role) {
        return true
    }
    if (role == RoomRole.Player) {
        return multiplayer.playerUsers.length >= MAX_PLAYERS
    }
    if (role == RoomRole.Spectator) {
        return !multiplayer.currentGameRoom?.allowSpectators
    }
    return false
}

const ROLE_LABELS: Record<RoomRole, MessageId> = {
    [RoomRole.Player]: 'room.roles.player',
    [RoomRole.Judge]: 'room.roles.judge',
    [RoomRole.Spectator]: 'room.roles.spectator',
}

function getRoomRoleTitle(role: RoomRole) {
    if (multiplayer.selfRoomRole == role) {
        return ''
    }
    if (role == RoomRole.Player && multiplayer.playerUsers.length >= MAX_PLAYERS) {
        return t('room.tableFull')
    }
    if (role == RoomRole.Spectator && !multiplayer.currentGameRoom?.allowSpectators) {
        return t('room.spectatorsNotAllowedHere')
    }
    return ''
}

async function changeRoomRole(role: RoomRole) {
    try {
        await setSelfRoomRole(role)
    } catch (error) {
        bus.alertError(tWithError('room.changeRoleError', error))
    }
}

/**
 *  Outdated users : they run an older version than the newest one in the room
 */

const outdatedPermIds = computed(
    () => new Set(multiplayer.outdatedRoomUsers.map(user => user.permId)),
)

const outdatedUserNames = computed(() =>
    multiplayer.outdatedRoomUsers.map(user => user.name).join(', '),
)

function isUserOutdated(user: User) {
    return outdatedPermIds.value.has(user.permId)
}

function getOutdatedTitle(user: User) {
    return t(user.version ? 'room.outdatedTitle' : 'room.outdatedTitleUnknown', {
        version: user.version ?? '',
        newest: multiplayer.newestRoomVersion ?? '',
    })
}

/**
 *  Helper functions on User status
 */

function getUserStatusClass(user: User) {
    if (multiplayer.currentGameRoom?.isStarted) {
        return 'started'
    }
    if (!multiplayer.userDecks[user.permId]) {
        return 'no-deck'
    }
    if (user.isReady) {
        return 'ready'
    }
    return 'not-ready'
}

function getUserStatusText(user: User) {
    if (!multiplayer.userDecks[user.permId]) {
        return t('room.noDeck')
    }
    if (user.isReady) {
        return t('room.ready')
    }
    return t('room.notReadyStatus')
}

function getDeckWarnings(user: User) {
    const deckList = multiplayer.userDecks[user.permId]
    if (!deckList) {
        return []
    }

    const counter = countCards(deckList)
    const warnings: Message[] = []

    if (counter.lib < MIN_LIB_SIZE || counter.lib > MAX_LIB_SIZE) {
        warnings.push(msg('room.libWarning', { size: counter.lib }))
    }
    if (counter.crypt < MIN_CRYPT_SIZE) {
        warnings.push(msg('room.cryptWarning', { size: counter.crypt }))
    }

    return warnings
}

/**
 *  Game Launching
 */

const isStartingGame = ref(false)

// In SCS mode the server may refuse the launch after launchGame() returned : the room is not
// started after all, and the host can try again.
watch(
    () => multiplayer.currentGameRoom?.isStarted,
    isStarted => {
        if (!isStarted) {
            isStartingGame.value = false
        }
    },
)

async function tryLaunchGame() {
    isStartingGame.value = true
    try {
        await launchGame()
    } catch (error) {
        bus.alertError(tWithError('mainMenu.startError', error))
        logging.captureException(error)
        isStartingGame.value = false
    }
}

/**
 *  Spectate/Reconnection with feedback
 */

const isConnecting = ref(false)

// Do we belong in the started game, whether or not spectators are allowed ? Either by holding
// a turn order position ( as opposed to selfIsPlayer, which is about the room seat ), or as a
// judge : that role can't be taken once the game is started.
const isPartOfGame = computed(() => isSelfSeated.value || multiplayer.selfIsJudge)

async function startConnectIntoGame(gameRoom?: any) {
    isConnecting.value = true
    try {
        await connectIntoGame(gameRoom)
    } catch (error) {
        bus.alertError(tWithError('lobby.reconnectError', error))
        logging.captureException(error)
    } finally {
        isConnecting.value = false
    }
}
</script>

<style lang="scss" scoped>
.panel-title {
    @include serif-heading(1.25rem);
    margin-bottom: 1rem;
}

/**
 *  Current Room Panel
 */

.current-room-panel {
    @include panel;
    display: flex;
    flex-direction: column;
    min-height: 0; // Prevents overflow issues in grid layouts
    flex-shrink: 0;
}

/**
 *  Room / Lobby chat tabs
 */

.room-chat-section {
    flex: 1;
    min-height: 280px;
}

.chat-tabs {
    display: flex;
    gap: 0.5rem;
}

.chat-tab {
    @include tab-button;
    position: relative;
    font-family: $font-serif;
    font-size: 1.25rem;
    font-weight: 300;
    padding: 0.25rem 1rem;

    &.chat-tab-active {
        @include tab-button-active;
    }
}

.chat-tab-badge {
    @include flex-center;
    position: absolute;
    top: -0.75rem;
    right: -0.5rem;
    min-width: 0.75rem;
    height: 1.25rem;
    padding: 0 0.25rem;
    font-weight: 600;
    color: $pearl-grey;
    background: $wine-crimson;
    border: 1px solid $warm-coral;
    border-radius: 1.25rem;
    z-index: 1;
}

.current-room-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.75rem;
}

.invite-link {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
    padding: 0.5rem 0.75rem;
    background: rgba($shadow-purple, 0.25);
    border: 1px solid $bone-grey;
}

.invite-label {
    color: $pearl-grey;
    font-family: $font-serif;
    white-space: nowrap;
}

.invite-url {
    flex: 0 1 420px;
    padding: 0.4rem 0.6rem;
    font-family: $font-mono;
    font-size: 0.85rem;
}

.invite-copy-btn {
    @include button-purple;
    padding: 0.4rem 1rem;
    min-width: 7rem;
}

.invite-hint {
    @include flex-center;
    gap: 0.4em;
    color: $silver-grey;
    font-size: 0.85rem;
    font-style: italic;
}

.room-settings {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    margin-bottom: 0.75rem;

    .toggle-switch-container {
        width: 340px;
    }
}

.room-settings-btn {
    @include icon-button;
    display: inline-block;
    margin-left: 0.25rem;
    font-size: inherit;
    color: $silver-grey;

    &:hover,
    &.active {
        color: white;
    }
}

.room-header-left {
    display: flex;
    align-items: start;
    gap: 1rem;
}

@mixin top-message {
    @include flex-center;
    // A flex box drops the space between the icon and the text
    gap: 0.4em;
    font-size: 0.9rem;
    font-weight: 500;
    font-style: italic;
    letter-spacing: 0.3px;
    border-radius: 0.5rem;
    padding: 0.5rem 1rem;
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
}

.seating-rolled-message {
    @include top-message;
    color: $vibrant-emerald;
    background: rgba($vibrant-emerald, 0.1);
    border: 1px solid $vibrant-emerald;
}

.saved-game-message {
    @include top-message;
    color: $pearl-grey;
    background: rgba($azure-blue, 0.1);
    border: 1px solid $azure-blue;
}

.leave-btn {
    @include button-red;
    padding: 0.5rem 1rem;
}

// The player tiles, with the role picker as a narrow column on their right
.room-body {
    display: flex;
    gap: 1rem;
    margin-bottom: 2rem;
    flex: 1; // Takes up available space, pushing game-controls down
}

.room-players {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    align-items: stretch;
    flex: 1; // Fills the row, keeping the role picker against the right edge
}

.room-player {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    padding: 1rem;
    background: linear-gradient(145deg, rgba($shadow-grey, 0.8) 0%, rgba(black, 0.9) 100%);
    border: 1px solid $ash-grey;
    border-radius: 0.25rem;
    min-width: 120px;
    height: auto;
}

.player-avatar {
    position: relative;

    .avatar-circle {
        &.ready {
            background: $dark-forest;
            border-color: $vibrant-emerald;
        }

        &.no-deck {
            background: $twilight-blue;
            border-color: $azure-blue;
        }

        &.not-ready {
            background: $wine-crimson;
            border-color: $warm-coral;
        }
    }
}

.player-details {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
}

.player-name {
    font-size: 0.9rem;
    color: $pearl-grey;
    font-family: $font-serif;
}

.player-status-text {
    font-size: 0.75rem;
    font-weight: 400;
    font-family: $font-serif;

    &.ready {
        color: $vibrant-emerald;
    }

    &.no-deck {
        color: $azure-blue;
    }

    &.not-ready {
        color: $warm-coral;
    }
}

.outdated-badge {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    width: fit-content;
    font-size: 0.7rem;
    color: $warm-coral;
    background: rgba($wine-crimson, 0.3);
    padding: 0.15rem 0.4rem;
    border: 1px solid $warm-coral;
}

.deck-warnings {
    display: flex;
    gap: 0.15rem;
    align-items: center;
}

.deck-warning {
    font-size: 0.7rem;
    color: $warm-coral;
    background: rgba($wine-crimson, 0.3);
    padding: 0.15rem 0.4rem;
    border-radius: 0.25rem;
    border: 1px solid $warm-coral;
}

.attack-arrow {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    margin: 3rem 0;
    opacity: 0.8;

    &.circular {
        position: relative;
        margin-left: 1rem;
    }

    .arrow-head {
        font-size: 2.5rem;
        color: $pale-grey;
        font-weight: bold;
        margin-top: -0.5rem;
    }

    .circular-arrow {
        font-size: 1.5rem;
        color: $pale-grey;
        transform: rotate(-45deg);
    }

    .attack-label {
        font-size: 0.8rem;
        color: $pale-grey;
        font-weight: 300;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-top: 0.25rem;
    }
}

.game-controls {
    border-top: 1px solid $bone-grey;
    padding-top: 1.5rem;
    margin-top: auto; // Pushes to bottom if there's extra space

    display: flex;
    flex-direction: row;
    justify-content: space-between;
}

.game-controls-left {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
}

/**
 *  Room roles : judges and spectators
 */

.room-side-roles {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-bottom: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid $ash-grey;
}

.side-seat-row {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.side-seat-label {
    font-size: 0.85rem;
    color: $silver-grey;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    min-width: 90px;
}

.side-seat-list {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
}

.side-seat {
    @include list-item;
    justify-content: flex-start;
    gap: 0.5rem;
    padding: 0.25rem 0.75rem;
    background: rgba($shadow-grey, 0.5);
    border-radius: 0.25rem;

    &.judge {
        background: rgba($shadow-teal, 0.4);
        border-color: $light-teal;
    }
}

.side-seat-name {
    font-size: 0.85rem;
    color: $pearl-grey;
    font-family: $font-serif;
}

.room-seat-picker {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    flex-shrink: 0; // Never squashed by the tiles
    align-self: center; // Centered in the vertical space of the tiles row
}

.room-seat-title {
    font-size: 0.85rem;
    color: $silver-grey;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    text-align: center;
    margin-bottom: 0.25rem;
}

.room-seat-btn {
    @include button-dark-grey;
    padding: 0.5rem 1rem;

    &.active {
        background: linear-gradient(135deg, $royal-purple 0%, $deep-purple 100%);
        border-color: $neon-purple;
        color: $pearl-grey;
        opacity: 1;
    }
}

.room-seat-message {
    @include inline-message;
    font-size: 0.9rem;
}

.game-controls-right {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
}

.connect-btn {
    @include button-purple;
}

.ready-btn {
    @include button-light-grey;

    &:not(:disabled) .ready-icon {
        color: $ready-green;
    }
}

.unready-btn {
    @include button-grey;

    .unready-icon {
        color: $icon-red;
    }
}

.start-game-btn {
    @include button-purple;
}

.roll-seating-btn {
    @include button-light-grey;
}

.pick-seating-btn {
    @include button-light-grey;
}

.host-message,
.spectate-disallowed,
.wait-for-players,
.outdated-message {
    color: $pale-grey;
    font-style: italic;
    @include active-gradient;
    border: 1px solid $mist-grey;
    border-radius: 0.5rem;
    font-weight: 300;
    letter-spacing: 0.3px;

    padding: 0.5rem 1rem;
    display: flex;
    align-items: center;
}

.outdated-message {
    gap: 0.4rem;
    color: $warm-coral;
    border-color: $warm-coral;
}

.no-deck-message {
    @include inline-message;
    font-size: 0.9rem;
}

.saved-game-badge {
    @include blue-secondary-badge;
    margin-top: 0.2rem;
}

.judge-badge {
    @include secondary-badge;
    color: $pearl-grey;
    background: $shadow-teal;
    border-color: $light-teal;
    margin-top: 0.2rem;
}

.spectator-badge {
    @include secondary-badge;
    color: $silver-grey;
    background: $ash-grey;
    margin-top: 0.2rem;
}

.game-started {
    @include inline-message;
    font-size: 1.4rem;
}

/**
 *  Pick Seating Mode
 */

.unseated-players {
    @include flex-center;
    gap: 1rem;
    background: rgba($shadow-purple, 0.2);
    border: 1px solid $mist-grey;
    border-radius: 0.5rem;
    padding: 0.75rem 1rem;
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
}

.unseated-label {
    font-size: 0.85rem;
    color: $silver-grey;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
}

.unseated-list {
    display: flex;
    gap: 0.75rem;
    align-items: center;
}

.unseated-player {
    @include list-item;
    justify-content: flex-start;
    gap: 0.5rem;
    padding: 0.25rem 0.75rem;
    background: rgba($shadow-grey, 0.5);
    border-radius: 0.25rem;
}

.unseated-player-name {
    font-size: 0.85rem;
    color: $pearl-grey;
    font-family: $font-serif;
}

.room-players.pick-seating {
    justify-content: center;
}

.available-seat {
    @include flex-center-column;
    justify-content: center;
    gap: 0.5rem;
    padding: 1rem;
    min-width: 120px;
    min-height: 120px;
    background: linear-gradient(145deg, rgba($deep-purple, 0.3) 0%, rgba($shadow-purple, 0.5) 100%);
    border: 2px dashed $mist-grey;
    border-radius: 0.25rem;
    cursor: pointer;
    transition: all 0.2s ease;

    &:hover {
        background: linear-gradient(
            145deg,
            rgba($deep-purple, 0.5) 0%,
            rgba($shadow-purple, 0.7) 100%
        );
        border-color: $dark-forest;
        transform: scale(1.05);
    }

    &.first-seat {
        min-width: 200px;
    }
}

.seat-icon {
    font-size: 2rem;
    color: $silver-grey;
}

.seat-label {
    font-size: 0.85rem;
    color: $pale-grey;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
}

.room-player.seated {
    border-color: $vibrant-emerald;
    box-shadow: 0 0 10px rgba($vibrant-emerald, 0.3);
}

.leave-seat-btn {
    @include button-red;
    padding: 0.25rem 0.5rem;
    font-size: 0.75rem;
    margin-top: 0.5rem;
}
</style>
