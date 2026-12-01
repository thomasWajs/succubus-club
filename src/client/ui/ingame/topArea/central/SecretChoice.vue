<template>
    <CentralPanel
        :title="t('gameControls.secretChoice')"
        @pointerdown.stop
        @pointerup.stop
        @pointermove.stop
        @click.stop
        @keydown.stop
        @keyup.stop
    >
        <div class="secret-interface">
            <input
                v-model="secretInput"
                class="secret-input"
                type="text"
                :placeholder="t('secretChoice.placeholder')"
                @keyup.enter="validateSecret"
            />

            <div class="secret-buttons">
                <button
                    class="game-button"
                    :disabled="!secretInput.trim()"
                    @click="validateSecret"
                >
                    {{ t('secretChoice.validate') }}
                </button>
                <button
                    class="game-button"
                    :disabled="storedSecret === null"
                    @click="revealSecret"
                >
                    {{ t('secretChoice.reveal') }}
                </button>
                <button
                    class="game-button is-danger"
                    @click="$emit('close')"
                >
                    {{ t('common.close') }}
                </button>
            </div>

            <span
                class="secret-status"
                :class="{ visible: storedSecret !== null }"
            >
                {{ t('secretChoice.locked') }}
            </span>
        </div>
    </CentralPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'

defineEmits<{
    (e: 'close'): void
}>()

/**
 * Secret Choice
 *
 * Let a player secretly type a choice, lock it in, then reveal it to everyone
 * at once ( like a bid or rock/paper/scissor ). The secret is kept locally
 * until revealed. This is not cheat-proof in SCS mode, but that's acceptable.
 */

const secretInput = ref('')
const storedSecret = ref<string | null>(null)

function validateSecret() {
    const value = secretInput.value.trim()
    if (!value) {
        return
    }
    storedSecret.value = value
    gameMutations.secretAnnounce.actSelf({})
}

function revealSecret() {
    if (storedSecret.value === null) {
        return
    }
    gameMutations.secretReveal.actSelf({ secret: storedSecret.value })
    secretInput.value = ''
    storedSecret.value = null
}
</script>

<style lang="scss">
.secret-interface {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.5rem;
    min-width: 260px;

    .secret-input {
        padding: 5px 6px;
        font-size: 14px;
        @include ui-input;
    }

    .secret-buttons {
        display: flex;
        justify-content: center;
        gap: 0.5rem;

        .game-button {
            padding: 0.25rem 1rem;
        }
    }

    .secret-status {
        text-align: center;
        font-size: 12px;
        font-style: italic;
        color: var(--ui-panel-text-muted);
        // Always reserve the space so the input/buttons don't move when it appears
        visibility: hidden;

        &.visible {
            visibility: visible;
        }
    }
}
</style>
