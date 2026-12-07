<template>
    <div
        ref="containerEl"
        class="popup-menu-container"
    >
        <button
            class="game-button popup-menu-trigger"
            @click="toggle"
        >
            <slot name="trigger">
                {{ label }}
            </slot>
            <span class="popup-caret">{{ isOpen ? '&#x25B2;' : '&#x25BC;' }}</span>
        </button>

        <!-- Open over the table : what the panel gets is not forwarded to it ( GameTopArea ) -->
        <div
            v-if="isOpen"
            class="context-menu popup-menu-panel"
            @mousedown.stop
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
        >
            <slot />
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useClickOutside } from '@/client/ui/composables/clickOutside.ts'

defineProps<{
    label: string
}>()

const isOpen = ref(false)
const containerEl = ref<HTMLElement>()

function toggle() {
    isOpen.value = !isOpen.value
}

function close() {
    isOpen.value = false
}

defineExpose({ close })

useClickOutside(containerEl, close)
</script>

<style lang="scss">
.popup-menu-container {
    position: relative;
}

.popup-menu-trigger {
    display: flex;
    align-items: center;
    gap: 4px;
}

.popup-caret {
    font-size: 8px;
    line-height: 1;
}

.popup-menu-panel {
    position: absolute;
    top: 100%;
    left: 0;
    margin-top: 4px;
    min-width: 150px;
    white-space: nowrap;
}
</style>
