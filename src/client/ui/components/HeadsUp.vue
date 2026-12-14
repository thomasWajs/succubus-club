<template>
    <div class="heads-up">
        <div class="heads-up-arrow" />
        <div class="heads-up-content">
            <div class="heads-up-message">
                <slot />
            </div>
            <button
                class="heads-up-button"
                @click="emit('dismiss')"
            >
                {{ t('common.gotIt') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
/**
 * A callout hanging below what it points at, with an arrow up at it, for a new feature the user may
 * miss. Positioned by the nearest positioned ancestor ( the element it points at, or its group ) :
 * its right edge on that ancestor's, and the arrow `--heads-up-arrow-right` from that edge.
 * `--heads-up-right` moves it out of line. The message is the slot
 */
import { t } from '@/client/i18n/index.ts'

const emit = defineEmits<{ dismiss: [] }>()
</script>

<style lang="scss" scoped>
.heads-up {
    position: absolute;
    top: calc(100% + 8px);
    right: var(--heads-up-right, 0);
    z-index: 1002;
    animation: headsUpAppear 0.5s ease-out;
}

.heads-up-content {
    background: var(--ui-callout-bg);
    padding: 12px 16px;
    min-width: 260px;
    max-width: 300px;
    color: var(--ui-text-on-dark);
    font-size: 14px;
    line-height: 1.4;
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.heads-up-message {
    text-align: left;

    // The bold word the message points at, rendered by the caller's own components
    :deep(strong) {
        color: #ffd700;
    }
}

.heads-up-button {
    @include button-grey;
    align-self: flex-end;
    color: var(--ui-text-on-dark);
    padding: 6px 12px;
}

.heads-up-arrow {
    position: absolute;
    top: -8px;
    right: var(--heads-up-arrow-right, 20px);
    width: 0;
    height: 0;
    border-left: 8px solid transparent;
    border-right: 8px solid transparent;
    border-bottom: 8px solid var(--ui-callout-bg);
}

@keyframes headsUpAppear {
    0% {
        opacity: 0;
        transform: translateY(10px);
    }
    100% {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>
