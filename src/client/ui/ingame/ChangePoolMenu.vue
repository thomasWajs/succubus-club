<template>
    <div
        v-if="gameBus.changePool.show"
        ref="changePoolRef"
        class="floating-menu pool-menu"
        :style="[menuSize, style]"
    >
        {{ t('changePool.title') }}
        <span
            class="inline-player-name"
            :style="playerTagStyle(gameBus.changePool.player)"
        >
            {{ gameBus.changePool.player!.name }}
        </span>

        <div class="pool-selector-amounts">
            <button
                v-for="i in 10"
                :key="i"
                class="game-button"
                @click="
                    gameMutations.changePool.actSelf({
                        player: gameBus.changePool.player!,
                        amount: 0 - i,
                    })
                "
            >
                {{ 0 - i }}
            </button>
        </div>

        <div class="pool-selector-amounts">
            <button
                v-for="i in 10"
                :key="i"
                class="game-button"
                @click="
                    gameMutations.changePool.actSelf({
                        player: gameBus.changePool.player!,
                        amount: i,
                    })
                "
            >
                {{ '+' + i }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { display } from '@/client/game/display.ts'
import { playerTagStyle } from '@/client/colors.ts'
import { getScreenPoint, getScreenScale } from '@/client/game/utils.ts'

const gameBus = useGameBusStore()
const changePoolRef = ref<HTMLElement | null>(null)

// Menu size, in world units ( it is scaled along with the game )
const MENU_WIDTH = 450
const MENU_HEIGHT = 150
const menuSize = { width: `${MENU_WIDTH}px`, height: `${MENU_HEIGHT}px` }
// Half height of the pool diamond, and the gap left between it and the menu, in world units
const DIAMOND_HALF_HEIGHT = 15
const MENU_GAP = 6

// Anchored just under the clicked pool diamond, horizontally centered on it, and kept within the
// game area. Centered on screen if the diamond position is unknown.
const style = computed(() => {
    const worldPosition = gameBus.changePool.worldPosition
    if (!worldPosition) {
        return {
            top: '40%',
            left: `${display.actualWidth / 2}px`,
            transform: `translate(-50%, -50%) scale(${display.scale})`,
        }
    }

    const scale = getScreenScale()
    const { x, y } = getScreenPoint(worldPosition.x, worldPosition.y)
    const halfWidth = (MENU_WIDTH * scale) / 2
    const height = MENU_HEIGHT * scale

    const left = Math.min(Math.max(x, halfWidth), display.actualWidth - halfWidth)
    const top = Math.min(
        y + (DIAMOND_HALF_HEIGHT + MENU_GAP) * scale,
        display.actualHeight - height,
    )

    return {
        top: `${top}px`,
        left: `${left}px`,
        transform: `scale(${scale}) translateX(-50%)`,
        transformOrigin: 'top left',
    }
})

// Close menu on the next click outside
watch(
    () => gameBus.changePool.show,
    isVisible => {
        if (isVisible) {
            const handleClickOutside = (event: MouseEvent) => {
                if (changePoolRef.value && !changePoolRef.value.contains(event.target as Node)) {
                    gameBus.changePool.show = false
                    document.removeEventListener('pointerdown', handleClickOutside)
                }
            }

            setTimeout(() => {
                document.addEventListener('pointerdown', handleClickOutside)
            }, 0)
        }
    },
)
</script>

<style lang="scss">
.pool-menu {
    background-color: var(--ui-raised-bg);
    color: var(--ui-panel-text);

    .game-button {
        margin-left: 4px;
    }
}

.pool-selector-amounts {
    margin: 20px 0;
    display: flex;

    button {
        flex-grow: 1;
        padding: 8px 6px;
    }
}
</style>
