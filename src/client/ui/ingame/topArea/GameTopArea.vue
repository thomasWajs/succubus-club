<template>
    <!--
    The v-if handle the case of reconnecting into a multiplayer game,
    and the state is not synced yet.
    In this case, there's no gameState.activePlayer, and that trigger errors.
    -->
    <div
        v-if="!bus.isResyncing"
        v-show="!gameBus.wieldCardStack.show"
        class="game-top-area-wrapper"
        :class="{ 'free-table': gameState.isFreeTable }"
    >
        <button
            v-if="gameState.isFreeTable"
            class="camera-trigger top-area-trigger"
            :title="isCollapsed ? t('gameControls.showControls') : t('gameControls.hideControls')"
            @click="isCollapsed = !isCollapsed"
        >
            {{ isCollapsed ? '▶' : '◀' }}
        </button>

        <div
            v-if="!gameState.isFreeTable || !isCollapsed"
            id="GameTopArea"
            :class="{ 'top-area-positioned': !gameState.isFreeTable }"
            :style="style"
            @pointermove="forwardPointerEvent"
            @pointerdown="forwardPointerEvent"
            @pointerup="forwardPointerEvent"
        >
            <TurnControls />

            <!-- An engine game has its undo and pass in the turn controls, and no table tools -->
            <GameControlsBar v-if="!gameState.isEngine" />

            <CentralBox />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useBusStore, useGameBusStore } from '@/client/store/bus.ts'
import { TOP_AREA_HEIGHT, TOP_AREA_WIDTH, TOP_AREA_X } from '@/shared/const/game.ts'
import { display } from '@/client/game/display.ts'
import { forwardPointerEvent } from '@/client/ui/composables/canvasPointer.ts'
import { useWorldOrigin } from '@/client/game/composables/useWorldOrigin.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import TurnControls from '@/client/ui/ingame/topArea/TurnControls.vue'
import GameControlsBar from '@/client/ui/ingame/topArea/GameControlsBar.vue'
import CentralBox from '@/client/ui/ingame/topArea/CentralBox.vue'

const bus = useBusStore()
const gameBus = useGameBusStore()
const gameState = useGameStateStore()

const isCollapsed = ref(false)

const worldOrigin = useWorldOrigin()

const style = computed(() => {
    const baseStyle = {
        width: `${TOP_AREA_WIDTH}px`,
        maxWidth: `${TOP_AREA_WIDTH}px`,
        height: `${TOP_AREA_HEIGHT}px`,
        maxHeight: `${TOP_AREA_HEIGHT}px`,
        transform: `scale(${display.scale})`,
    }

    if (gameState.isFreeTable) {
        return baseStyle
    }

    return {
        ...baseStyle,
        top: `${worldOrigin.value.y}px`,
        left: `${TOP_AREA_X * display.scale + worldOrigin.value.x}px`,
    }
})
</script>

<style lang="scss">
.game-top-area-wrapper {
    display: contents;

    &.free-table {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 1001;
        display: flex;
        flex-direction: row;
        align-items: flex-start;
        gap: 4px;
    }
}

#GameTopArea {
    box-sizing: border-box;
    background-color: transparent;
    padding: $top-area-padding 0;
    display: flex;
    flex-direction: column;
    transform-origin: top left;
    // Not clipped : the menus of the controls bar open over the table ( the central box is )
}

.top-area-positioned {
    position: absolute;
}
</style>
