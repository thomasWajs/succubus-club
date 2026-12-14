<template>
    <CentralPanel
        v-if="!embedded"
        class="engine-choices"
        :class="{ 'is-back': isBack }"
        :title="title"
    >
        <slot />
    </CentralPanel>

    <div
        v-else
        class="engine-choices embedded"
    >
        <slot />
    </div>
</template>

<script lang="ts">
// The last panel that went away : while an answer is on its way, the decision is gone and the next
// one asks again ( a click on "+1 influence" ), the panel is the same coming back
const BACK_WITHIN = 1000
const gone: { title?: string; at: number } = { at: -Infinity }
</script>

<script setup lang="ts">
/**
 * One group of the engine's choices : a panel of the central box of its own, or, embedded, a block
 * of the panel that holds it ( the action's, the combat's, the referendum's ), without the chrome
 * nor the title : that panel already says what is going on.
 *
 * A panel that comes back as it was, right after it went, does not appear again : it would flash
 * between two answers of the same kind.
 */
import { onUnmounted } from 'vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'

const props = defineProps<{
    title?: string
    embedded?: boolean
}>()

const isBack =
    !props.embedded && gone.title == props.title && performance.now() - gone.at < BACK_WITHIN

onUnmounted(() => {
    if (!props.embedded) {
        gone.title = props.title
        gone.at = performance.now()
    }
})
</script>

<style lang="scss">
.central-panel.engine-choices.is-back {
    animation: none;
}
</style>
