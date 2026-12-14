<template>
    <div
        v-show="!core.gameIsReady"
        class="loading-screen"
    >
        <LoadingIndicator />
    </div>

    <!--
    Wait for the game state to be ready, so can load card images correctly.
    This is only needed when joining a loaded multiplayer game.
    -->
    <div
        v-if="core.gameStateIsReady"
        v-show="core.gameIsReady"
        id="Game"
    >
        <!-- <TopBar /> -->
        <Play />
        <GameGameRightColumn v-show="display.rightColumnVisible" />
        <GameTopArea />
        <EngineSettingsBox v-if="gameState.isEngine" />
        <CameraControls />
        <ZoomedCard />
        <Transition name="focus-overlay">
            <div
                v-if="gameBus.focusModeTransitioning"
                class="focus-overlay"
            />
        </Transition>
        <FocusModeDisclaimer ref="focusModeDisclaimerRef" />
        <ThemePrompt ref="themePromptRef" />
    </div>
</template>

<script setup lang="ts">
import Play from '@/client/game/Play.vue'
import GameGameRightColumn from '@/client/ui/ingame/rightColumn/GameRightColumn.vue'
import GameTopArea from '@/client/ui/ingame/topArea/GameTopArea.vue'
import EngineSettingsBox from '@/client/ui/ingame/engine/EngineSettingsBox.vue'
import CameraControls from '@/client/ui/ingame/CameraControls.vue'
import { useCoreStore } from '@/client/store/core.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { display } from '@/client/game/display.ts'
import ZoomedCard from '@/client/ui/ingame/ZoomedCard.vue'
import FocusModeDisclaimer from '@/client/ui/ingame/FocusModeDisclaimer.vue'
import ThemePrompt from '@/client/ui/ingame/ThemePrompt.vue'
import { themePromptPending } from '@/client/gateway/themePrompt.ts'
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { setFeedbackButtonVisible } from '@/client/logging.ts'
import LoadingIndicator from '@/client/ui/components/LoadingIndicator.vue'

const core = useCoreStore()
const gameBus = useGameBusStore()
const gameState = useGameStateStore()

// The floating "Report a bug" button would sit on the right column : the menu tab holds it
onMounted(() => setFeedbackButtonVisible(false))
onUnmounted(() => setFeedbackButtonVisible(true))

const focusModeDisclaimerRef = ref<InstanceType<typeof FocusModeDisclaimer> | null>(null)

const themePromptRef = ref<InstanceType<typeof ThemePrompt> | null>(null)

// Offer the dark theme to players from before it, once the table is shown
watch(
    () => core.gameIsReady && themePromptPending.value,
    async ask => {
        if (ask) {
            // The dialog is in #Game, rendered once the game state is ready
            await nextTick()
            themePromptRef.value?.show()
        }
    },
    { immediate: true },
)

watch(
    () => gameBus.focusMode,
    newVal => {
        if (newVal) {
            focusModeDisclaimerRef.value?.showDisclaimer()
        }
    },
)
</script>

<style lang="scss" scoped>
#Game {
    width: 100%;
    height: 100vh;
    overflow: hidden;
    display: flex;
    // Inherited by everything that sets no colour of its own
    color: var(--ui-panel-text);

    font-family: $ui-font;
    // Equal-width digits : counters and timers don't shift when they change
    font-variant-numeric: tabular-nums;
}

.loading-screen {
    @include flex-center;

    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;

    z-index: 1000;
}

.focus-overlay {
    position: absolute;
    inset: 0;
    // Close to the tabletop of each theme ( grey, charcoal ), so the cover doesn't flash
    background: light-dark($pale-grey, $charcoal-grey);
    opacity: 1;
    z-index: 1500;
    pointer-events: none;
}

.focus-overlay-enter-active,
.focus-overlay-leave-active {
    transition: opacity 0.2s ease;
}

.focus-overlay-enter-from,
.focus-overlay-leave-to {
    opacity: 0;
}
</style>
