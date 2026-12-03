<template>
    <dialog
        ref="dialogRef"
        class="train-bot-disclaimer-modal"
    >
        <div class="modal-content">
            <h2>{{ t('trainBotDisclaimer.title') }}</h2>
            <p>{{ t('trainBotDisclaimer.inDevelopment') }}</p>
            <I18nT
                keypath="trainBotDisclaimer.limits"
                scope="global"
                tag="p"
            >
                <template #combat>
                    <strong>{{ t('trainBotDisclaimer.combat') }}</strong>
                </template>
            </I18nT>
            <p>{{ t('trainBotDisclaimer.purpose') }}</p>

            <div class="modal-footer">
                <label class="dont-show-again">
                    <input
                        v-model="dontShowAgain"
                        type="checkbox"
                    />
                    {{ t('trainBotDisclaimer.dontShowAgain') }}
                </label>

                <button
                    class="understood-button"
                    @click="closeModal"
                >
                    {{ t('trainBotDisclaimer.understood') }}
                </button>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { I18nT } from 'vue-i18n'
import { t } from '@/client/i18n/index.ts'

const dialogRef = ref<HTMLDialogElement | null>(null)
const dontShowAgain = ref(false)

const LOCAL_STORAGE_KEY = 'train-bot-disclaimer-dismissed'

// Store the resolve function for the current promise
let currentResolve: VoidFunction | null = null

function checkShouldShowDisclaimer(): boolean {
    // Check if user has dismissed the disclaimer before
    const hasDismissedBefore = localStorage.getItem(LOCAL_STORAGE_KEY)
    return !hasDismissedBefore
}

function closeModal() {
    if (dontShowAgain.value) {
        localStorage.setItem(LOCAL_STORAGE_KEY, 'true')
    }

    dialogRef.value?.close()

    // Resolve the promise if there's one waiting
    if (currentResolve) {
        currentResolve()
        currentResolve = null
    }
}

// Export function that returns a Promise
defineExpose({
    showDisclaimer: (): Promise<void> => {
        return new Promise<void>(resolve => {
            if (!checkShouldShowDisclaimer()) {
                // If disclaimer was already dismissed, resolve immediately
                resolve()
                return
            }

            // Store the resolve function and show the modal
            currentResolve = resolve
            dialogRef.value?.showModal()
        })
    },
})
</script>

<style lang="scss" scoped>
.train-bot-disclaimer-modal {
    @include modal-dialog;
    max-width: 600px;
    width: 90%;
}

.modal-content {
    @include modal-content;
    color: $ghost-white;
    text-align: center;
}

.modal-content h2 {
    @include modal-title;
}

.modal-content p {
    margin-bottom: 1rem;
    line-height: 1.5;
}

.modal-content strong {
    color: $pearl-grey;
    font-weight: bold;
}

.modal-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 1.5rem;
    gap: 1rem;
}

.dont-show-again {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: $ghost-white;
    cursor: pointer;
    font-size: 0.9rem;
}

.dont-show-again input[type='checkbox'] {
    @include custom-checkbox;
}

.understood-button {
    @include button-purple;
}
</style>
