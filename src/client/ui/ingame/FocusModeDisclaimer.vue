<template>
    <dialog
        ref="dialogRef"
        class="focus-mode-disclaimer-modal"
    >
        <div class="modal-content">
            <h2>{{ t('commands.focusMode') }}</h2>
            <p>{{ t('focusMode.description') }}</p>
            <I18nT
                keypath="focusMode.zoomHint"
                scope="global"
                tag="p"
            >
                <template #key><strong>"Z"</strong></template>
            </I18nT>

            <div class="modal-footer">
                <label class="dont-show-again">
                    <input
                        v-model="dontShowAgain"
                        type="checkbox"
                    />
                    {{ t('common.dontShowAgain') }}
                </label>

                <button
                    class="understood-button"
                    @click="closeModal"
                >
                    {{ t('focusMode.understood') }}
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

const LOCAL_STORAGE_KEY = 'focus-mode-disclaimer-dismissed'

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
.focus-mode-disclaimer-modal {
    border: none;
    padding: 0;
    max-width: 600px;
    width: 90%;
    z-index: 1200;

    &::backdrop {
        background: rgba(0, 0, 0, 0.8);
    }
}

.modal-content {
    background: var(--ui-floating-bg);
    color: var(--ui-text-on-dark);
    padding: 2rem;
    text-align: center;
}

.modal-content h2 {
    color: light-dark($pearl-grey, $dusk-grey-9);
    margin-bottom: 1rem;
    font-size: 1.5rem;
}

.modal-content p {
    margin-bottom: 1rem;
    line-height: 1.5;
}

.modal-content strong {
    color: light-dark($pearl-grey, $dusk-grey-9);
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
    color: var(--ui-text-on-dark);
    cursor: pointer;
    font-size: 0.9rem;
}

.dont-show-again input[type='checkbox'] {
    appearance: none;
    width: 18px;
    height: 18px;
    border: 2px solid light-dark($pearl-grey, $dusk-grey-8);
    background: transparent;
    cursor: pointer;
    position: relative;

    &:checked {
        background: light-dark($royal-purple, $plum);
        border-color: light-dark($royal-purple, $violet);
    }

    &:checked::after {
        content: '✓';
        position: absolute;
        top: -2px;
        left: 2px;
        color: white;
        font-size: 14px;
        font-weight: bold;
    }
}

.understood-button {
    @include button-purple;
}
</style>
