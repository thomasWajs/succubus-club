<template>
    <dialog
        ref="dialogRef"
        class="engine-resume-modal"
        @close="onClose"
    >
        <div class="modal-content">
            <h2>{{ t('engineResume.title') }}</h2>
            <p>{{ t('engineResume.body') }}</p>

            <div class="modal-actions">
                <button
                    class="resume-button"
                    @click="choose('resume')"
                >
                    {{ t('engineResume.continue') }}
                </button>
                <button
                    class="new-button"
                    @click="choose('new')"
                >
                    {{ t('engineResume.startNew') }}
                </button>
                <button
                    class="cancel-button"
                    @click="choose(null)"
                >
                    {{ t('common.cancel') }}
                </button>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { t } from '@/client/i18n/index.ts'

export type EngineResumeChoice = 'resume' | 'new'

const dialogRef = ref<HTMLDialogElement | null>(null)

let choice: EngineResumeChoice | null = null
let currentResolve: ((choice: EngineResumeChoice | null) => void) | null = null

// The dialog closed, by a button or by Escape ( which chooses nothing )
function onClose() {
    currentResolve?.(choice)
    currentResolve = null
    choice = null
}

function choose(picked: EngineResumeChoice | null) {
    choice = picked
    dialogRef.value?.close()
}

defineExpose({
    // What to do with the game in progress : null when the user backs out
    ask: (): Promise<EngineResumeChoice | null> => {
        return new Promise(resolve => {
            currentResolve = resolve
            dialogRef.value?.showModal()
        })
    },
})
</script>

<style lang="scss" scoped>
.engine-resume-modal {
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
    line-height: 1.5;
}

.modal-actions {
    @include modal-actions;
}

.resume-button {
    @include button-purple;
}

.new-button {
    @include button-grey;
}

.cancel-button {
    @include button-dark-grey;
}
</style>
