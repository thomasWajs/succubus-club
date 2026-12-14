<template>
    <div
        class="floating-action"
        :class="[
            { disabled, small, decision: !!decision },
            decision?.stem && `stem-${decision.stem}`,
        ]"
        :style="style"
        @mousedown="onMouseDown"
        @mouseup="onMouseUp"
        @click="disabled ? null : emit('click', $event)"
    >
        <slot />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getScreenScale } from '@/client/game/utils.ts'
import { useCanvasShield } from '@/client/game/composables/useCanvasShield.ts'
import type { FloatingActionDecision } from '@/client/ui/context/floating/floatingActionsLayout.ts'

const { top, left, translate, disabled, small, decision } = defineProps<{
    top: number
    left: number
    translate?: string
    disabled?: boolean
    small?: boolean
    decision?: FloatingActionDecision
}>()

// The presses on the action are not the table's
const { onMouseDown, onMouseUp } = useCanvasShield()

const style = computed(() => {
    let transform = `scale(${getScreenScale()})`
    if (translate) {
        transform += ` ${translate}`
    }
    return {
        top: `${top}px`,
        left: `${left}px`,
        transform,
        ...(decision ? { '--decision-color': decision.color } : {}),
    }
})

/**
 * Expose/Emit
 */

const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<style lang="scss">
// Flat, the accent marks the hovered action. Only a decision has a glow
.floating-action {
    position: absolute;

    background: var(--ui-floating-bg);
    color: var(--ui-text-on-dark);

    transform-origin: top left;
    box-sizing: border-box;
    height: 45px;
    padding: 12px 18px;

    border: 2px solid var(--ui-floating-border);

    cursor: pointer;
    user-select: none;

    font-size: 14px;
    letter-spacing: 0.3px;

    z-index: 1049;

    // A common minimum width keeps the wheel balanced : short labels like Bleed
    // or Hunt would otherwise look much narrower than Card In Hand.
    &:not(.small) {
        min-width: 105px;
        text-align: center;
    }

    &.small {
        height: 26px;
        padding: 4px 5px;
        font-size: 11px;
    }

    &.disabled {
        background: var(--ui-floating-control-bg);
        color: var(--ui-text-on-dark-muted);
        cursor: not-allowed;
    }

    // Blood hint on the light theme, the muted purple accent on the dark one
    &:hover:not(.disabled) {
        border-color: light-dark(rgba($blood-red, 0.35), $heather);
        background: light-dark($burgundy-red, $plum);
    }

    // What the game is waiting on : in the color of the glow of its card, with a stem toward the
    // card. Taller than the others, not wider, so it can't cover the action of the next card.
    &.decision {
        @include decision-frame;

        display: flex;
        align-items: center;
        justify-content: center;

        @include decision-stem;

        &.small {
            height: 32px;
        }

        &:hover:not(.disabled) {
            border-color: var(--decision-color);
            background: color-mix(in srgb, var(--decision-color) 55%, var(--ui-floating-bg));
        }
    }
}
</style>
