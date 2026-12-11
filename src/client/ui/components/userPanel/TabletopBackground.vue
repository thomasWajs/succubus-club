<template>
    <div class="background-panel">
        <div class="label-container">
            <div class="input-label preference-label">
                {{ t('userPanel.background.customize') }}
            </div>
            <div
                v-if="savedImage"
                class="save-feedback success"
            >
                {{ t('common.saved') }}
            </div>
        </div>

        <div
            class="background-dropzone"
            :class="{ 'drag-over': isDraggingBackground }"
            :style="{ backgroundImage: `url(${tabletopBackgroundUrl})` }"
            @click="triggerBackgroundUpload"
            @dragover.prevent="isDraggingBackground = true"
            @dragleave.prevent="isDraggingBackground = false"
            @drop.prevent="handleBackgroundDrop"
        >
            <div class="background-dropzone-overlay">
                <span>{{ t('userPanel.background.dropzone') }}</span>
            </div>
        </div>

        <!-- Hidden file input -->
        <input
            ref="backgroundInput"
            type="file"
            accept="image/*"
            style="display: none"
            @change="handleBackgroundFileInput"
        />

        <div class="input-label builtin-label">
            {{ t('userPanel.background.builtin') }}
        </div>
        <div class="builtin-backgrounds">
            <button
                v-for="name in BUILTIN_BACKGROUNDS"
                :key="name"
                class="builtin-thumbnail"
                :class="{ active: activeBuiltinBackground === name }"
                :style="{ backgroundImage: `url(${builtinBackgroundUrl(name)})` }"
                :title="name"
                @click="selectBuiltinBackground(name)"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
    activeBuiltinBackground,
    BUILTIN_BACKGROUNDS,
    BuiltinBackground,
    builtinBackgroundUrl,
    setBuiltinBackground,
    setTabletopBackground,
    tabletopBackgroundUrl,
} from '@/client/gateway/background.ts'
import { t } from '@/client/i18n/index.ts'

const savedImage = ref(false)

function showSaveFeedback() {
    savedImage.value = true
    setTimeout(() => {
        savedImage.value = false
    }, 2000)
}

const backgroundInput = ref<HTMLInputElement | null>(null)
const isDraggingBackground = ref(false)

function triggerBackgroundUpload() {
    backgroundInput.value?.click()
}

async function applyBackgroundFile(file: File | null | undefined) {
    if (!file || !file.type.startsWith('image/')) {
        return
    }
    await setTabletopBackground(file)
    showSaveFeedback()
}

async function handleBackgroundFileInput(event: Event) {
    const target = event.target as HTMLInputElement
    await applyBackgroundFile(target.files?.[0])
    // Reset so selecting the same file again still triggers a change event
    target.value = ''
}

async function handleBackgroundDrop(event: DragEvent) {
    isDraggingBackground.value = false
    await applyBackgroundFile(event.dataTransfer?.files?.[0])
}

async function selectBuiltinBackground(name: BuiltinBackground) {
    await setBuiltinBackground(name)
    showSaveFeedback()
}
</script>

<style lang="scss" scoped>
.background-panel {
    max-width: 550px;
}

.background-dropzone {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    border: 2px dashed $bone-grey;
    border-radius: 6px;
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    cursor: pointer;
    overflow: hidden;
    transition: border-color 0.15s ease;

    &:hover,
    &.drag-over {
        border-color: $vibrant-emerald;
    }
}

.background-dropzone-overlay {
    @include flex-center;
    position: absolute;
    inset: 0;
    text-align: center;
    padding: 1rem;
    color: white;
    background-color: rgba($shadow-grey, 0.55);
    opacity: 0;
    transition: opacity 0.15s ease;

    .background-dropzone:hover &,
    .background-dropzone.drag-over & {
        opacity: 1;
    }
}

.builtin-label {
    display: block;
    margin-top: 20px;
    margin-bottom: 8px;
}

.builtin-backgrounds {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
}

.builtin-thumbnail {
    width: 80px;
    height: 45px;
    padding: 0;
    border: 2px solid $bone-grey;
    border-radius: 4px;
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    cursor: pointer;
    transition:
        border-color 0.15s ease,
        transform 0.15s ease;

    &:hover {
        transform: scale(1.05);
        border-color: $vibrant-emerald;
    }

    &.active {
        border-color: $vibrant-emerald;
        box-shadow: 0 0 0 2px rgba($vibrant-emerald, 0.4);
    }
}
</style>
