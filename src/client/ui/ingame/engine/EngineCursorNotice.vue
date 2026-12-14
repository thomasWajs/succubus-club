<template>
    <!-- Over everything and out of the scaled top area, where the pointer was, not to shift anything -->
    <Teleport to="body">
        <div
            v-if="engine.notice && place"
            class="engine-cursor-notice"
            :style="place"
            role="status"
        >
            {{ translate(engine.notice) }}
        </div>
    </Teleport>
</template>

<script setup lang="ts">
/**
 * What the engine tells in reply to a move ( a move it refuses, a window that was passed... ), told
 * where the player is looking : by the pointer, as it was when the notice came. It stays where it
 * was told, it does not follow the pointer. The store drops it after a while, or at the next move.
 */
import { ref, watch } from 'vue'
import { translate } from '@/client/i18n/index.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { getScreenPoint } from '@/client/game/utils.ts'

const engine = useEngineStore()
const gameBus = useGameBusStore()

// Below the pointer in the upper half of the screen, above it in the lower half ; centered on it
// and kept inside the window
const GAP_BELOW = 24
const GAP_ABOVE = 15
const MARGIN = 8
const HALF_WIDTH = 160

const place = ref<Record<string, string> | null>(null)

// The game keeps the pointer in world coordinates ( gameBus.pointerPosition, fed by the table and
// by the top area ) : the middle of the window until it moved
function pointerOnScreen() {
    const world = gameBus.pointerPosition
    return world ?
            getScreenPoint(world.x, world.y)
        :   { x: window.innerWidth / 2, y: window.innerHeight / 2 }
}

function placeAtPointer(): Record<string, string> {
    const pointer = pointerOnScreen()
    const left = Math.max(
        HALF_WIDTH + MARGIN,
        Math.min(pointer.x, window.innerWidth - HALF_WIDTH - MARGIN),
    )
    return {
        left: `${left}px`,
        ...(pointer.y < window.innerHeight / 2 ?
            { top: `${pointer.y + GAP_BELOW}px` }
        :   { bottom: `${window.innerHeight - pointer.y + GAP_ABOVE}px` }),
    }
}

// At the moment it is told ( not at the next render ) : the pointer moves on
watch(
    () => engine.notice,
    notice => {
        place.value = notice ? placeAtPointer() : null
    },
    { flush: 'sync' },
)
</script>

<style lang="scss">
.engine-cursor-notice {
    position: fixed;
    z-index: 1060;
    box-sizing: border-box;
    width: max-content;
    // Twice the half width the box is kept inside the window by
    max-width: 320px;
    padding: 6px 10px;
    transform: translateX(-50%);
    // It only tells : the pointer goes through it, to what is under
    pointer-events: none;

    background: var(--ui-button-danger-bg);
    border: solid 1px var(--ui-button-danger-border);
    color: var(--ui-contrast-text);
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    animation: EngineCursorNoticeAppear 0.2s ease-out;
}

// Its own : the centering is a transform too
@keyframes EngineCursorNoticeAppear {
    0% {
        opacity: 0;
        transform: translateX(-50%) scale(0.92);
    }
    100% {
        opacity: 1;
        transform: translateX(-50%) scale(1);
    }
}
</style>
