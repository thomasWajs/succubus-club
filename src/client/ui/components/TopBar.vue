<template>
    <div class="topbar">
        <div class="topbar-content">
            <div class="topbar-left">
                <RouterLink to="/">
                    <img
                        class="sc-logo"
                        src="/assets/logo.png"
                    />
                </RouterLink>

                <RouterLink
                    to="/about"
                    class="about-link"
                >
                    <span class="about-icon">?</span>
                    {{ t('topBar.about') }}
                </RouterLink>

                <template v-if="!isMobileDevice">
                    <span
                        class="fullscreen-button"
                        :class="{ 'show-hint-arrow': showFullscreenHint }"
                        @click="isFullscreen ? exitFullscreen() : requestFullscreen()"
                    >
                        ⛶
                    </span>

                    <div
                        v-if="showFullscreenHint"
                        class="fullscreen-hint"
                    >
                        {{ t('topBar.fullscreenHint') }}
                    </div>
                </template>
            </div>

            <div
                v-if="!isMobileDevice"
                class="topbar-center"
            >
                <div
                    class="deck-display"
                    :class="{ 'no-deck': !core.selfDeck }"
                    @click="bus.isDeckPanelOpen = true"
                >
                    <DeckIcon class="deck-icon" />
                    <span class="deck-name">{{
                        core.selfDeck?.name ?? t('topBar.noDeckSelected')
                    }}</span>
                </div>
            </div>

            <div class="topbar-right">
                <span
                    v-if="showNavigationLinks"
                    class="practice-button"
                    :title="t('topBar.discoverInterface')"
                    @click="startPracticeGame()"
                >
                    {{ t('topBar.discoverInterface') }}
                </span>

                <span
                    v-if="showNavigationLinks"
                    class="availability-button"
                    :title="t('topBar.playerAvailability')"
                    @click="router.push({ name: ROUTES.PlayerAvailability })"
                >
                    {{ t('topBar.playerAvailability') }}
                </span>

                <LanguageSwitcher v-if="!isMobileDevice" />

                <div
                    v-if="!isMobileDevice"
                    class="user-profile-display"
                    @click="bus.isUserProfilePanelOpen = true"
                >
                    {{ core.userProfile.playerName ?? t('topBar.user') }}
                    <UserAvatar
                        :avatar="core.userProfile.avatar"
                        :playerName="core.userProfile.playerName"
                        width="40px"
                        height="40px"
                        fontSize="12px"
                    />
                </div>
            </div>
        </div>

        <TrainBotDisclaimer ref="trainBotDisclaimerRef" />
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useBusStore } from '@/client/store/bus.ts'
import { useCoreStore } from '@/client/store/core.ts'
import UserAvatar from '@/client/ui/components/UserAvatar.vue'
import DeckIcon from '@/client/ui/components/DeckIcon.vue'
import LanguageSwitcher from '@/client/ui/components/LanguageSwitcher.vue'
import TrainBotDisclaimer from '@/client/ui/components/TrainBotDisclaimer.vue'
import { t, tWithError } from '@/client/i18n/index.ts'
import router, { ROUTES } from '@/client/ui/router.ts'
import { isMobileDevice } from '@/client/game/display.ts'
import { HD_WIDTH, WORLD_HEIGHT } from '@/shared/const/game.ts'
import { setupTrainGame, startGame } from '@/client/state/setup.ts'
import { InvalidDeck } from '@/shared/types/errors.ts'
import * as logging from '@/client/logging.ts'

const core = useCoreStore()
const bus = useBusStore()

// Hide the links in the game room : navigating away from a room drops
// the player out of it, so we don't offer that jump from there.
const showNavigationLinks = computed(() => router.currentRoute.value.name !== ROUTES.GameRoom)

/**
 * Practice game
 */

const trainBotDisclaimerRef = ref<InstanceType<typeof TrainBotDisclaimer> | null>(null)

async function startPracticeGame() {
    if (core.gameIsStarted) {
        throw new Error(`Game is already started`)
    }

    // No deck yet ( a first visit ) : no error to show, the deck panel lets the user pick one
    if (!core.selfDeck) {
        bus.askDeckForGame('practice')
        return
    }

    // Show disclaimer modal and wait for user to acknowledge
    if (trainBotDisclaimerRef.value) {
        await trainBotDisclaimerRef.value.showDisclaimer()
    }

    try {
        setupTrainGame()
        startGame()
        // Trigger first bot turn manually
        setTimeout(() => core.conductor?.runDecisionMaking(), 2000)
    } catch (error) {
        bus.alertError(tWithError('mainMenu.startError', error))
        if (!(error instanceof InvalidDeck)) {
            logging.captureException(error)
        }
    }
}

// The deck panel asks for the game once the deck it was opened for is loaded
watch(
    () => bus.gameAwaitingDeck,
    () => {
        if (bus.consumeRequestedGame('practice')) {
            startPracticeGame()
        }
    },
)

// The welcome modal of the main menu starts the same game
defineExpose({ startPracticeGame })

/**
 * Full Screen handling
 */

function requestFullscreen() {
    document.documentElement.requestFullscreen()
}

function exitFullscreen() {
    document.exitFullscreen()
}

const isFullscreen = ref(!!document.fullscreenElement)
const updateFullscreenState = () => {
    isFullscreen.value = !!document.fullscreenElement
}

// `display` is only populated once a game scene is mounted, so the main menu tracks the window itself
const windowWidth = ref(window.innerWidth)
const windowHeight = ref(window.innerHeight)
const updateWindowSize = () => {
    windowWidth.value = window.innerWidth
    windowHeight.value = window.innerHeight
}

onMounted(() => {
    document.addEventListener('fullscreenchange', updateFullscreenState)
    window.addEventListener('resize', updateWindowSize)
})
onUnmounted(() => {
    document.removeEventListener('fullscreenchange', updateFullscreenState)
    window.removeEventListener('resize', updateWindowSize)
})

/* This function could get collapsed into a single return statements, but then it gets illegible */
const showFullscreenHint = computed(() => {
    if (isFullscreen.value || router.currentRoute.value.name != ROUTES.MainMenu || isMobileDevice) {
        return false
    }
    return (
        (windowWidth.value < HD_WIDTH && window.screen.width > windowWidth.value) ||
        (windowHeight.value < WORLD_HEIGHT && window.screen.height > windowHeight.value)
    )
})
</script>

<style lang="scss">
.topbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: $topbar-height;
    background: radial-gradient(ellipse at top center, $midnight-purple 30%, black 90%);

    border-bottom: 1px solid rgba($royal-purple, 0.2);
    z-index: 900;
    display: flex;
    align-items: center;
}

.topbar-content {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
    padding: 0 1rem;
    width: 100%;

    font-size: 1rem;
    font-weight: 500;
}

.topbar-left,
.topbar-center,
.topbar-right {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.topbar-left {
    justify-self: start;
    position: relative;

    display: flex;
    gap: 2rem;
}

.topbar-center {
    justify-self: center;
}

.topbar-right {
    justify-self: end;
    display: flex;
    gap: 2rem;
    position: relative; // Add this to create positioning context
}

.sc-logo {
    width: 40px;
    height: 40px;
}

.fullscreen-button,
.practice-button,
.availability-button,
.about-link,
.user-profile-display,
.deck-display {
    @include flex-center;
    white-space: nowrap;
    gap: 0.5rem;
    cursor: pointer;
    color: $silver-grey;
    font-size: 1.1rem;

    &:hover {
        filter: brightness(125%);
    }
}

.about-link {
    @include flex-center;

    text-decoration: none;
    gap: 0.5rem;
}

.about-icon {
    @include flex-center-inline;
    margin-top: -1px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1px solid $pearl-grey;
    font-size: 14px;
    font-weight: bold;
}

.new-badge {
    @include new-badge;
}

.deck-display.no-deck {
    color: $blood-red;
}

.deck-icon {
    width: 40px;
    height: 40px;
    flex-shrink: 0;

    // Compensate for the gap inside the svg icon
    margin-bottom: -0.5rem;
}

.fullscreen-button {
    width: 40px;
    height: 40px;

    font-size: 1.6rem;
    font-weight: 600;
    position: relative;

    &.show-hint-arrow::after {
        content: '🠹';
        position: absolute;
        top: calc(100%); // Position below the button
        left: 50%;
        transform: translateX(-50%);
        font-size: 2.5rem;
        color: $pearl-grey;
        z-index: 800;
    }
}

.fullscreen-hint {
    position: fixed;
    top: 85px;
    left: 0;
    padding: 16px 16px;
    background: radial-gradient(ellipse at center, rgba($royal-purple, 0.7) 60%, transparent 80%);
    font-size: 1.1rem;
    white-space: nowrap;
    z-index: 800;
}
</style>
