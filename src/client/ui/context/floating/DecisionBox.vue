<template>
    <div
        class="decision-box"
        :class="[above ? 'stem-above' : 'stem-below', { 'is-still': still }]"
        :style="style"
        @mousedown="onMouseDown"
        @mouseup="onMouseUp"
    >
        <slot />
    </div>
</template>

<script setup lang="ts">
/**
 * A box over the table that holds what the game is waiting on, shown from what it is about : a
 * card, a button. It is framed like the floating actions of a decision ( same color, same haze )
 * and points at its anchor with a stem.
 *
 * It sits below the anchor, or above it when the anchor is in the lower half of the screen, and
 * stays inside the table.
 */
import { computed } from 'vue'
import { display } from '@/client/game/display.ts'
import { useCanvasShield } from '@/client/game/composables/useCanvasShield.ts'

// What the box points at, in pixels of the window : the middle of it, its top and its bottom
export type DecisionAnchor = { x: number; top: number; bottom: number }

const { anchor, color } = defineProps<{
    anchor: DecisionAnchor
    // Any CSS color
    color: string
    // Only tells something, waits on nothing : it does not pulse
    still?: boolean
}>()

// The presses on the box are not the table's
const { onMouseDown, onMouseUp } = useCanvasShield()

const WIDTH = 260
// Room for the stem between the box and its anchor
const GAP = 12
// Kept from the edges of the table, and from the corners of the box for the stem
const MARGIN = 8
const STEM_MARGIN = 14

const above = computed(() => (anchor.top + anchor.bottom) / 2 > display.actualHeight / 2)

const left = computed(() =>
    Math.max(MARGIN, Math.min(anchor.x - WIDTH / 2, display.actualWidth - WIDTH - MARGIN)),
)

const style = computed(() => ({
    left: `${left.value}px`,
    top: `${above.value ? anchor.top - GAP : anchor.bottom + GAP}px`,
    width: `${WIDTH}px`,
    transform: above.value ? 'translateY(-100%)' : undefined,
    '--decision-color': color,
    '--stem-x': `${Math.max(STEM_MARGIN, Math.min(anchor.x - left.value, WIDTH - STEM_MARGIN))}px`,
}))
</script>

<style lang="scss">
.decision-box {
    position: absolute;
    z-index: 1049;
    box-sizing: border-box;
    padding: 8px 10px;
    border: 2px solid;
    color: var(--ui-text-on-dark);

    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;

    // After the border : it sets its color
    @include decision-frame;
    @include decision-stem;

    // It only tells : under the boxes that wait on a click, so it never covers them
    &.is-still {
        animation: none;
        z-index: 1048;
    }
}
</style>
