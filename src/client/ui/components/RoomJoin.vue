<template>
    <div class="room-join">
        <h2 class="room-join-title">
            <I18nT
                v-if="displayName"
                keypath="roomJoin.room"
                scope="global"
                tag="span"
            >
                <template #name>
                    <span class="room-join-name">{{ displayName }}</span>
                </template>
            </I18nT>
            <template v-else>{{ t('roomJoin.joiningARoom') }}</template>
        </h2>

        <LoadingIndicator
            v-if="step === 'connecting' || step === 'joining'"
            :label="t(step === 'connecting' ? 'roomJoin.connecting' : 'roomJoin.joining')"
        />

        <form
            v-else-if="step === 'form'"
            class="room-join-form"
            @submit.prevent="onSubmit"
        >
            <label
                v-if="needsName"
                class="input-group"
            >
                <span class="input-label">{{ t('roomJoin.choosePlayerName') }}</span>
                <input
                    v-model="playerName"
                    class="input-field"
                    :placeholder="t('roomJoin.enterName')"
                />
            </label>

            <label
                v-if="needsPassword"
                class="input-group"
            >
                <span class="input-label">{{ t('roomJoin.passwordProtected') }}</span>
                <input
                    v-model="password"
                    type="text"
                    class="input-field"
                    :class="{ 'password-error-input': passwordError }"
                    :placeholder="t('roomJoin.enterPassword')"
                    @input="passwordError = false"
                />
                <span
                    v-if="passwordError"
                    class="room-join-error"
                >
                    {{ t('roomJoin.incorrectPassword') }}
                </span>
            </label>

            <button
                type="submit"
                class="room-join-btn"
                :disabled="!canSubmit"
            >
                {{ t('roomJoin.joinRoom') }}
            </button>
        </form>

        <div
            v-else
            class="room-join-message"
        >
            <template v-if="step === 'notFound'">
                <p>{{ t('roomJoin.notFound') }}</p>
                <p v-if="!isRoomIdRef">{{ t('roomJoin.createAgain') }}</p>
            </template>
            <p v-else-if="error">{{ translate(error) }}</p>

            <div class="room-join-actions">
                <button
                    v-if="step === 'notFound' && !isRoomIdRef"
                    class="room-join-btn"
                    @click="onCreateRoom"
                >
                    {{ t('roomJoin.createRoom', { name: createName }) }}
                </button>
                <button
                    class="room-join-secondary-btn"
                    @click="onGoToLobby"
                >
                    {{ t('roomJoin.goToLobby') }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCoreStore } from '@/client/store/core.ts'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import { findGameRoom, joinLobby } from '@/client/multiplayer/lobby.ts'
import { checkRoomPassword, joinGameRoom, recallRoomKey } from '@/client/multiplayer/room.ts'
import { Key } from '@/client/multiplayer/encryption.ts'
import { DEFAULT_PLAYER_NAME } from '@/client/gateway/db.ts'
import { GameRoom } from '@/shared/types/multiplayer.ts'
import { ROUTES } from '@/client/ui/router.ts'
import LoadingIndicator from '@/client/ui/components/LoadingIndicator.vue'
import * as logging from '@/client/logging.ts'
import { I18nT } from 'vue-i18n'
import { t, translate } from '@/client/i18n/index.ts'
import { type I18NMessage, msg } from '@/shared/i18n/message.ts'

type JoinStep = 'connecting' | 'form' | 'joining' | 'notFound' | 'error'

// A room id ( a pasted room URL, a page refresh ), or the name slug of a join link
const { roomRef } = defineProps<{
    roomRef: string
}>()

const emit = defineEmits<{
    joined: []
}>()

const core = useCoreStore()
const multiplayer = useMultiplayerStore()
const router = useRouter()

const step = ref<JoinStep>('connecting')
const gameRoom = ref<GameRoom | null>(null)
const error = ref<I18NMessage | null>(null)

const isRoomIdRef = /^room-[\w-]{21}$/.test(roomRef)
const displayName = computed(() => gameRoom.value?.name ?? (isRoomIdRef ? '' : roomRef))

// A first-time visitor picks a name before showing up in the room
const needsName = core.userProfile.playerName === DEFAULT_PLAYER_NAME
const playerName = ref('')

const needsPassword = ref(false)
const password = ref('')
const passwordError = ref(false)
// Remembered by this tab when it was already in the room ( a page refresh )
let rememberedKey: Key | null = null

const canSubmit = computed(
    () =>
        (!needsName || playerName.value.trim() !== '') &&
        (!needsPassword.value || password.value !== ''),
)

onMounted(start)

async function start() {
    if (!(await joinLobby())) {
        fail(msg('roomJoin.errors.lobby'))
        return
    }

    let found: GameRoom | null
    try {
        found = await findGameRoom(roomRef)
    } catch (error) {
        logging.captureException(error)
        fail(msg('roomJoin.errors.rooms'))
        return
    }
    if (!found) {
        step.value = 'notFound'
        return
    }
    gameRoom.value = found

    // Already there ( e.g. the host opening their own link )
    if (multiplayer.currentGameRoomId === found.id) {
        emit('joined')
        return
    }

    if (found.isSavedGame && !found.competingPlayers.includes(multiplayer.selfUser.permId)) {
        fail(msg('roomJoin.errors.savedGame'))
        return
    }

    rememberedKey = recallRoomKey(found)
    needsPassword.value = found.hasPassword && !rememberedKey

    if (needsName || needsPassword.value) {
        step.value = 'form'
        return
    }
    await enter(rememberedKey ?? undefined)
}

async function onSubmit() {
    const room = gameRoom.value
    if (!room || !canSubmit.value) {
        return
    }

    let key = rememberedKey ?? undefined
    if (needsPassword.value) {
        const checkedKey = await checkRoomPassword(room, password.value)
        if (!checkedKey) {
            passwordError.value = true
            return
        }
        key = checkedKey
    }

    if (needsName) {
        core.userProfile.playerName = playerName.value.trim()
        core.userProfile.save()
    }

    await enter(key)
}

async function enter(key?: Key) {
    const room = gameRoom.value
    if (!room) {
        return
    }
    step.value = 'joining'

    // The room is set early in the join, before the slower network setup : show it
    // right away, like the lobby does.
    let hasEmitted = false
    const stop = watch(
        () => multiplayer.currentGameRoomId,
        roomId => {
            if (roomId === room.id && !hasEmitted) {
                hasEmitted = true
                emit('joined')
            }
        },
    )
    await joinGameRoom(room, key)
    stop()

    if (multiplayer.currentGameRoomId !== room.id) {
        fail(msg('roomJoin.errors.join'))
        return
    }
    if (!hasEmitted) {
        emit('joined')
    }
}

function fail(message: I18NMessage) {
    error.value = message
    step.value = 'error'
}

// Room names get their spaces back from the link dashes
const createName = computed(() => roomRef.replace(/-/g, ' '))

function onCreateRoom() {
    router.push({ name: ROUTES.Lobby, query: { create: createName.value } })
}

function onGoToLobby() {
    router.push({ name: ROUTES.Lobby })
}
</script>

<style lang="scss" scoped>
.room-join {
    @include panel;
    @include flex-center-column;
    box-sizing: border-box;
    gap: 1.5rem;
    width: 480px;
    margin: 4rem auto 0;
    padding: 2rem;
}

.room-join-title {
    @include serif-heading(1.6rem);
    text-align: center;
    color: $silver-grey;
}

.room-join-name {
    color: $ghost-white;
    font-weight: 400;
}

.room-join-form {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    width: 100%;
}

.password-error-input {
    border-color: $warm-coral;
}

.room-join-error {
    color: $warm-coral;
    font-size: 0.85rem;
}

.room-join-message {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    text-align: center;
    color: $silver-grey;
    line-height: 1.5;

    p {
        margin: 0;
    }
}

.room-join-actions {
    display: flex;
    justify-content: center;
    gap: 1rem;
    margin-top: 1rem;
}

.room-join-btn {
    @include button-purple;
}

.room-join-secondary-btn {
    @include button-grey;
}
</style>
