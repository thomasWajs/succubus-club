<template>
    <TransitionGroup name="floating">
        <FloatingAction
            v-for="action in actions"
            :key="action.label + action.top + action.left"
            :top="action.top"
            :left="action.left"
            :translate="action.translate"
            :disabled="action.disabled"
            :small="action.small"
            :decision="action.decision"
            @click="action.onClick"
        >
            {{ action.label }}
        </FloatingAction>
    </TransitionGroup>
</template>

<script setup lang="ts">
/**
 * The floating actions of the cards, faded in and out as they come and go.
 */
import FloatingAction from '@/client/ui/context/floating/FloatingAction.vue'
import type { FloatingActionData } from '@/client/ui/context/floating/floatingActionsLayout.ts'

defineProps<{
    actions: FloatingActionData[]
}>()
</script>

<style lang="scss">
.floating-enter-active {
    transition: opacity 0.1s ease-out;
    transition-delay: 0.05s;
}

.floating-leave-active {
    transition: opacity 0.1s ease-in;
}

.floating-enter-from,
.floating-leave-to {
    opacity: 0;
}
</style>
