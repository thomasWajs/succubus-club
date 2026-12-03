<template>
    <button
        class="game-button"
        :disabled="command.isDisabled()"
        @click="command.trigger()"
    >
        <slot />
        <kbd
            v-if="command.repr"
            :class="{ 'after-label': $slots.default }"
            >{{ command.repr }}</kbd
        >
    </button>
</template>

<script setup lang="ts">
import type { Command } from '@/client/game/composables/useCommands.ts'

defineProps<{
    command: Command
}>()
</script>

<style lang="scss" scoped>
// Some buttons only show their key : nothing to space it from
.after-label {
    margin-left: 0.35em;
}
</style>
