<template>
    <dialog
        ref="dialogRef"
        class="welcome-modal"
    >
        <div class="modal-content">
            <h2>{{ t('welcomeModal.title') }}</h2>
            <p>{{ t('welcomeModal.thrilled') }}</p>
            <p>{{ t('welcomeModal.firstTime') }}</p>
            <div class="modal-buttons">
                <button
                    class="discover-button"
                    @click="discoverInterface"
                >
                    {{ t('welcomeModal.discoverInterface') }}
                </button>
                <button
                    class="close-button"
                    @click="closeModal"
                >
                    {{ t('welcomeModal.noThanks') }}
                </button>
                <button
                    class="learn-more-link"
                    @click="goToAbout"
                >
                    {{ t('welcomeModal.learnMore') }}
                </button>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ROUTES } from '@/client/ui/router.ts'
import { isMobileDevice } from '@/client/game/display.ts'
import { t } from '@/client/i18n/index.ts'

const emit = defineEmits<{
    discoverInterface: []
}>()

const router = useRouter()
const dialogRef = ref<HTMLDialogElement | null>(null)

const LOCAL_STORAGE_KEY = 'succubus-club-visited'

function checkFirstVisit() {
    if (isMobileDevice) {
        return
    }

    // Check if user has visited before
    const hasVisitedBefore = localStorage.getItem(LOCAL_STORAGE_KEY)

    if (!hasVisitedBefore) {
        dialogRef.value?.showModal()
    }
}

function markAsVisited() {
    localStorage.setItem(LOCAL_STORAGE_KEY, 'true')
    dialogRef.value?.close()
}

function goToAbout() {
    markAsVisited()
    router.push({ name: ROUTES.About })
}

function discoverInterface() {
    markAsVisited()
    emit('discoverInterface')
}

function closeModal() {
    markAsVisited()
}

// Check for first visit when component mounts
onMounted(() => {
    checkFirstVisit()
})
</script>

<style lang="scss" scoped>
.welcome-modal {
    @include modal-dialog;
    max-width: 640px;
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
    align-items: center;
}

.discover-button {
    @include button-purple;
}

.close-button {
    @include button-dark-grey;
}

// Tertiary option : a button for the behavior, a link for the look
.learn-more-link {
    padding: 0;
    border: none;
    background: none;
    color: $link-blue;
    font: inherit;
    cursor: pointer;

    &:hover {
        text-decoration: underline;
    }
}
</style>
