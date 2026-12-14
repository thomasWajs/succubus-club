<template>
    <div
        v-if="players.isPlayer"
        ref="containerEl"
        class="display-menu"
    >
        <button
            class="bar-button"
            :class="{ active: isOpen }"
            :title="t('gameControls.display')"
            @click="isOpen = !isOpen"
        >
            <Icon name="monitor-cog" />
        </button>

        <!-- Opens under the button group : positioned by the nearest positioned ancestor -->
        <div
            v-if="isOpen"
            class="context-menu display-menu-panel"
            @mousedown.stop
        >
            <div
                v-if="!gameState.isFreeTable"
                class="scale-controls"
            >
                <span
                    class="scale-label"
                    :style="{ fontSize: `${cardScaleLabelFontSize}px` }"
                >
                    {{ t('gameControls.cardScale') }}
                </span>
                <div class="scale-buttons">
                    <CommandButton :command="commands.DecreaseScale"> - </CommandButton>
                    <span class="scale-text">{{
                        `${Math.round(((players.selfPlayer?.scale ?? 0) * 100) / 10) * 10}%`
                    }}</span>
                    <CommandButton :command="commands.IncreaseScale"> + </CommandButton>
                </div>
            </div>
            <CommandButton
                v-if="!gameState.isFreeTable"
                :command="commands.FocusMode"
                class="align-center"
            >
                {{ t('commands.focusMode') }}
            </CommandButton>
            <button
                v-if="gameState.isFreeTable"
                class="game-button align-center"
                @click="resetFreeTableCamera"
            >
                {{ t('gameControls.resetCamera') }}
            </button>
            <button
                class="game-button align-center"
                @click="resetLayout"
            >
                {{ t('gameControls.resetLayout') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { fittedFontSize } from '@/client/i18n/fit.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { resetLayout } from '@/client/game/display.ts'
import { resetFreeTableCamera } from '@/client/game/camera.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import { useClickOutside } from '@/client/ui/composables/clickOutside.ts'
import CommandButton from '@/client/ui/ingame/CommandButton.vue'
import Icon from '@/client/ui/components/Icon.vue'

const gameState = useGameStateStore()
const players = usePlayersStore()
const commands = useCommands()

const isOpen = ref(false)
const containerEl = ref<HTMLElement>()

useClickOutside(containerEl, () => {
    isOpen.value = false
})

// The scale label shrinks with its length, but never below a readable size : what is still too
// long for its room wraps on a second line ( see .scale-label )
const SCALE_LABEL_MIN_FONT_SIZE = 10

const cardScaleLabelFontSize = computed(() =>
    Math.max(SCALE_LABEL_MIN_FONT_SIZE, fittedFontSize(t('gameControls.cardScale'), 12, 19)),
)
</script>

<style lang="scss" scoped>
// Same icon button as the rest of the bar. Filled while the menu is open
.bar-button {
    @include column-bar-button;

    &.active {
        color: var(--ui-bar-text);
        background-color: light-dark(rgba($vibrant-emerald, 0.3), $plum);
    }
}
</style>

<style lang="scss">
.display-menu-panel {
    position: absolute;
    top: 100%;
    right: 0;
    min-width: 150px;
    white-space: nowrap;

    .game-button {
        width: 100%;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 15px;
        font-size: 12px;
    }

    .scale-controls {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 2px 5px;
        color: white;
        font-size: 12px;
        font-weight: 600;
        width: 240px;

        // Content-sized, so the label gets everything else
        .scale-buttons {
            display: flex;
            align-items: center;
            gap: 8px;

            // Fixed width : the +/- buttons stay compact in every language
            .game-button {
                justify-content: center;
                min-width: 28px;
                width: auto;

                padding: 3px 0;
                border: 1px solid var(--ui-control-border);
                background: var(--ui-control-bg);
                color: white;
                cursor: pointer;

                &:hover {
                    filter: brightness(1.25);
                }
            }
        }
    }
}
</style>
