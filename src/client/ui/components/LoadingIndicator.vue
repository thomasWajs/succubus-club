<template>
    <div class="loading-container">
        <div class="loading-symbol">
            <div class="vampiric-ankh">☥</div>
        </div>
        <div class="loading-text">{{ label ?? t('common.loading') }}</div>
        <div class="loading-ellipsis">
            <span>.</span>
            <span>.</span>
            <span>.</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'

defineProps<{
    label?: string
}>()
</script>

<style lang="scss" scoped>
.loading-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2rem;
    z-index: 1;
}

.loading-symbol {
    position: relative;
}

.vampiric-ankh {
    font-size: 6rem;
    color: $ghost-white;
    text-shadow:
        0 0 20px rgba($ghost-white, 0.5),
        2px 2px 4px rgba(black, 0.8);
    animation: gothic-pulse 2s ease-in-out infinite;
    font-family: $font-serif;
    font-weight: bold;
}

.loading-text {
    font-size: 1.8rem;
    color: $ghost-white;
    font-family: $ui-title-font;
    font-weight: 300;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    text-shadow: 2px 2px 4px rgba(black, 0.8);
    opacity: 0.9;
}

.loading-ellipsis {
    display: flex;
    gap: 0.3rem;
    margin-top: -1rem;

    span {
        font-size: 2rem;
        color: $mist-grey;
        animation: ellipsis-fade 1.5s ease-in-out infinite;
        font-family: $font-serif;
        text-shadow: 1px 1px 2px rgba(black, 0.8);

        &:nth-child(2) {
            animation-delay: 0.3s;
        }

        &:nth-child(3) {
            animation-delay: 0.6s;
        }
    }
}

@keyframes gothic-pulse {
    0%,
    100% {
        transform: scale(1);
        opacity: 0.8;
    }
    50% {
        transform: scale(1.05);
        opacity: 1;
        text-shadow:
            0 0 30px rgba($ghost-white, 0.8),
            2px 2px 4px rgba(black, 0.8);
    }
}

@keyframes ellipsis-fade {
    0%,
    80%,
    100% {
        opacity: 0.3;
    }
    40% {
        opacity: 1;
    }
}
</style>
