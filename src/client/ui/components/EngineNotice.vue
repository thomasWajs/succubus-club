<template>
    <dialog
        ref="dialogRef"
        class="engine-notice-modal"
        @close="onClose"
    >
        <div class="modal-content">
            <h2>{{ t('engineNotice.title') }}</h2>
            <I18nT
                keypath="engineNotice.intro"
                scope="global"
                tag="p"
            >
                <template #site>
                    <strong>engine.krcg.org</strong>
                </template>
            </I18nT>
            <I18nT
                keypath="engineNotice.recording"
                scope="global"
                tag="p"
            >
                <template #recorded>
                    <strong>{{ t('engineNotice.recorded') }}</strong>
                </template>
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
                    {{ t('engineNotice.understood') }}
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

const LOCAL_STORAGE_KEY = 'engine-notice-dismissed'

let currentResolve: VoidFunction | null = null

function checkShouldShowNotice(): boolean {
    const hasDismissedBefore = localStorage.getItem(LOCAL_STORAGE_KEY)
    return !hasDismissedBefore
}

function onClose() {
    if (currentResolve) {
        currentResolve()
        currentResolve = null
    }
}

function closeModal() {
    if (dontShowAgain.value) {
        localStorage.setItem(LOCAL_STORAGE_KEY, 'true')
    }
    dialogRef.value?.close()
}

defineExpose({
    showNotice: (): Promise<void> => {
        return new Promise<void>(resolve => {
            if (!checkShouldShowNotice()) {
                resolve()
                return
            }

            currentResolve = resolve
            dialogRef.value?.showModal()
        })
    },
})
</script>

<style lang="scss" scoped>
.engine-notice-modal {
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
