<template>
    <button
        ref="button"
        class="game-button engine-button"
        @mouseenter="onEnter"
        @mouseleave="hide"
        @click="hide"
    >
        <span
            ref="label"
            class="engine-button-text"
        >
            <slot :full="false">
                <EngineText
                    :text="text ?? ''"
                    plain
                />
            </slot>
        </span>

        <!-- The whole text when the button is too small for it : over everything, not clipped -->
        <Teleport to="body">
            <div
                v-if="full"
                class="engine-button-full"
                :style="full"
            >
                <slot :full="true">
                    <EngineText
                        :text="text ?? ''"
                        plain
                        full
                    />
                </slot>
            </div>
        </Teleport>
    </button>
</template>

<script setup lang="ts">
/**
 * A button whose text is the engine's : of any length, in a space that is not. The text wraps on two
 * lines at most ; what does not fit is shown whole beside the button while the pointer is on it.
 *
 * Its size is the container's to decide ( EngineButtons ). The text is the engine's, or the slot's
 * for what the engine does not say in words ( icons ). The vampires go by their short name in the
 * button, and by their whole name in the text shown whole ( the slot is told which, as `full` ).
 */
import { ref, useTemplateRef } from 'vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'

defineProps<{ text?: string }>()

const button = useTemplateRef('button')
const label = useTemplateRef('label')

// Where the whole text is shown : below the button, above it in the lower half of the screen
const GAP = 6
const MARGIN = 8
const HALF_WIDTH = 160
const full = ref<Record<string, string> | null>(null)

// A line is taller than the box that holds it by a few pixels in some browsers ( the line box of a
// fallback font ) : the text is cut when a good part of a line is out of the box
const CUT_MARGIN = 6

function isCut(element: HTMLElement): boolean {
    return (
        element.scrollHeight > element.clientHeight + CUT_MARGIN ||
        element.scrollWidth > element.clientWidth + 1
    )
}

function onEnter() {
    const text = label.value
    const rect = button.value?.getBoundingClientRect()
    if (!text || !rect || !isCut(text)) {
        return
    }
    const x = Math.max(
        HALF_WIDTH + MARGIN,
        Math.min(rect.left + rect.width / 2, window.innerWidth - HALF_WIDTH - MARGIN),
    )
    const below = rect.top + rect.height / 2 < window.innerHeight / 2
    full.value = {
        left: `${x}px`,
        ...(below ?
            { top: `${rect.bottom + GAP}px` }
        :   { bottom: `${window.innerHeight - rect.top + GAP}px` }),
    }
}

function hide() {
    full.value = null
}
</script>

<style lang="scss">
.game-button.engine-button {
    // The text decides its lines, not the button's no-wrap ( the two classes win over it )
    white-space: normal;
    // Its own floor, not the width a clamped text asks for in some browsers
    min-width: 3.5em;

    .engine-button-text {
        min-width: 0;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
        overflow-wrap: anywhere;
        text-align: center;
    }
}

.engine-button-full {
    position: fixed;
    z-index: 1060;
    box-sizing: border-box;
    width: max-content;
    // Twice the half width the box is kept inside the window by
    max-width: 320px;
    padding: 6px 10px;
    transform: translateX(-50%);
    // It only tells : the pointer goes through it, to the buttons around
    pointer-events: none;

    background: var(--ui-tooltip-bg);
    border: solid 1px var(--ui-tooltip-border);
    color: var(--ui-text-on-dark);
    font-size: 13px;
    font-weight: 600;
    text-align: center;
}
</style>
