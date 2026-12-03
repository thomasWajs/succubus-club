<template>
    <dialog
        ref="dialogRef"
        class="translation-notice-modal"
        @cancel.prevent="dismissTranslationNotice"
    >
        <div class="modal-content">
            <h2>{{ t('translationNotice.title') }}</h2>
            <p>{{ t('translationNotice.aiGenerated') }}</p>
            <I18nT
                keypath="translationNotice.feedback"
                scope="global"
                tag="p"
            >
                <template #github>
                    <a
                        href="https://github.com/thomasWajs/succubus-club/issues/"
                        target="_blank"
                    >
                        {{ t('about.contribute.githubIssues') }}
                    </a>
                </template>
                <template #discord>
                    <a
                        href="https://discord.com/users/502548674547810366"
                        target="_blank"
                    >
                        Discord
                    </a>
                </template>
            </I18nT>
            <p>{{ t('translationNotice.review') }}</p>
            <div class="modal-buttons">
                <button
                    class="close-button"
                    @click="dismissTranslationNotice"
                >
                    {{ t('translationNotice.understood') }}
                </button>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { I18nT } from 'vue-i18n'
import { t } from '@/client/i18n/index.ts'
import { dismissTranslationNotice, translationNoticeLanguage } from '@/client/i18n/uiLanguage.ts'

const dialogRef = ref<HTMLDialogElement | null>(null)

function sync(language: unknown) {
    if (language) {
        dialogRef.value?.showModal()
    } else {
        dialogRef.value?.close()
    }
}

watch(translationNoticeLanguage, sync)

// The language of the browser is applied before the app mounts, so the notice may already be pending
onMounted(() => {
    if (translationNoticeLanguage.value) {
        sync(translationNoticeLanguage.value)
    }
})
</script>

<style lang="scss" scoped>
.translation-notice-modal {
    @include modal-dialog;
    max-width: 500px;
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

.modal-buttons {
    @include modal-actions;
}

.close-button {
    @include button-purple;
}
</style>
