<template>
    <TopBar />

    <div
        id="MainMenu"
        class="main-content"
    >
        <div
            v-if="showWebGLBanner"
            class="warning-banner"
        >
            <p>
                {{ t('mainMenu.webgl.disabled') }}
                <br /><br />
                {{ t('mainMenu.webgl.recommendation') }}
            </p>
        </div>

        <div
            v-if="showSmallScreenBanner"
            class="warning-banner"
        >
            <p>
                {{
                    t('mainMenu.smallScreen.requirement', {
                        width: MIN_WIDTH_TO_PLAY,
                        height: MIN_HEIGHT_TO_PLAY,
                        screen: screenDimensions,
                    })
                }}
                <br /><br />
                {{ t('mainMenu.smallScreen.advice') }}
            </p>
        </div>

        <div id="WelcomeSignWrapper">
            <img
                id="WelcomeSign"
                :class="{ isAnniversary }"
                :src="welcomeSignSrc"
                alt="Succubus Club"
            />
            <template v-if="isEndOfYear">
                <span
                    v-for="(light, i) in GARLAND_LIGHTS"
                    :key="i"
                    class="garland-light"
                    :style="{
                        left: `${light.x}%`,
                        top: `${light.y}%`,
                        '--color': GARLAND_COLORS[i % GARLAND_COLORS.length],
                        '--delay': `${-i * 1.1}s`,
                    }"
                />
            </template>
        </div>

        <div
            v-if="showMobileMessage"
            id="MobileMessage"
        >
            <p>{{ t('mainMenu.mobile.unsupported') }}</p>

            <p>
                {{ t('mainMenu.mobile.learnMore') }}
                <RouterLink :to="{ name: ROUTES.About }">
                    {{ t('mainMenu.mobile.aboutPage') }}
                </RouterLink>
            </p>
        </div>

        <template v-else>
            <button
                class="main-menu-button"
                @click="goToLobby()"
            >
                {{ t('mainMenu.joinLobby') }}
            </button>

            <button
                class="main-menu-button"
                @click="startTrainGame()"
            >
                {{ t('mainMenu.startTraining') }}
            </button>

            <button
                class="main-menu-button"
                @click="startPuppeteerGame()"
            >
                {{ t('mainMenu.startPuppeteer') }}
            </button>

            <button
                class="main-menu-button"
                @click="startEngineGame()"
            >
                {{ t('mainMenu.startEngine') }}
                <span
                    v-if="engineInProgress"
                    class="in-progress-tag"
                >
                    {{ t('mainMenu.engineInProgress') }}
                </span>
            </button>

            <button
                class="main-menu-button"
                @click="bus.isSavedGamesPanelOpen = true"
            >
                {{ t('mainMenu.loadSavedGame') }}
            </button>

            <button
                v-if="ENABLE_DEV_FREE_TABLE"
                class="main-menu-button"
                @click="startDevFreeTableGame()"
            >
                DEV FREE TABLE
            </button>
        </template>
    </div>

    <a
        v-if="!showMobileMessage"
        id="DarkPackLogo"
        href="https://www.paradoxinteractive.com/games/world-of-darkness/community/dark-pack-agreement"
        target="_blank"
    >
        <img
            src="/assets/darkpackLogo.png"
            :alt="t('mainMenu.darkPackLogo')"
        />
    </a>

    <IdleModal />
    <ChangelogModal />
    <WelcomeModal />
    <TrainBotDisclaimer ref="trainBotDisclaimerRef" />
    <EngineNotice ref="engineNoticeRef" />
    <EngineResume ref="engineResumeRef" />
    <PuppeteerModal ref="puppeteerModalRef" />
</template>

<script setup lang="ts">
import { useCoreStore } from '@/client/store/core.ts'
import {
    setupFreeTableGame,
    setupPuppeteerGame,
    setupTrainGame,
    startGame,
} from '@/client/state/setup.ts'
import {
    abandonEngineGame,
    engineGameInProgress,
    engineGameStillRuns,
    resumeEngineGame,
    setupEngineGame,
} from '@/client/engine/setup.ts'
import { EngineGone, EngineTaken } from '@/client/engine/host/errors.ts'
import EngineResume from '@/client/ui/components/EngineResume.vue'
import { useRouter } from 'vue-router'
import TopBar from '@/client/ui/components/TopBar.vue'
import { waitUntil } from '@/shared/utils.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { ROUTES } from '@/client/ui/router.ts'
import WelcomeModal from '@/client/ui/components/WelcomeModal.vue'
import ChangelogModal from '@/client/ui/components/ChangelogModal.vue'
import TrainBotDisclaimer from '@/client/ui/components/TrainBotDisclaimer.vue'
import EngineNotice from '@/client/ui/components/EngineNotice.vue'
import PuppeteerModal from '@/client/ui/components/PuppeteerModal.vue'
import IdleModal from '@/client/ui/components/IdleModal.vue'
import { computed, onMounted, ref } from 'vue'
import * as logging from '@/client/logging.ts'
import {
    isCrawler,
    isMobileDevice,
    MIN_HEIGHT_TO_PLAY,
    MIN_WIDTH_TO_PLAY,
    screenDimensions,
    screenTooSmall,
} from '@/client/game/display.ts'
import { hasWebGL } from '@/client/initClient.ts'

import { InvalidDeck } from '@/shared/types/errors.ts'
import { t, translate, tWithError } from '@/client/i18n/index.ts'

const core = useCoreStore()
const bus = useBusStore()
const router = useRouter()
const trainBotDisclaimerRef = ref<InstanceType<typeof TrainBotDisclaimer> | null>(null)
const engineNoticeRef = ref<InstanceType<typeof EngineNotice> | null>(null)
const engineResumeRef = ref<InstanceType<typeof EngineResume> | null>(null)
const puppeteerModalRef = ref<InstanceType<typeof PuppeteerModal> | null>(null)

const ENABLE_DEV_FREE_TABLE = import.meta.env.VITE_ENABLE_DEV_FREE_TABLE

/**
 *  Welcome Sign
 */

const welcomeSignSrc = computed(() => {
    if (isAnniversary.value) return '/assets/1year.jpg'
    if (isEndOfYear.value) return '/assets/welcomeSignEndOfYear.png'
    return '/assets/welcomeSign.png'
})

// Show the end of year sign from Dec 15th to Dec 31st (inclusive), every year, in UTC
const isEndOfYear = computed(() => {
    const now = new Date()
    return now.getUTCMonth() === 11 && now.getUTCDate() >= 15
})

const GARLAND_COLORS = ['#ffc864', '#ff7a6a', '#8cd28c']

// Positions in percent of the welcome sign image, on bulbs drawn in welcomeSignEndOfYear.png
const GARLAND_LIGHTS = [
    { x: 20, y: 33.9 },
    { x: 18.3, y: 51.5 },
    { x: 29.5, y: 64.4 },
    { x: 67.8, y: 24.3 },
    { x: 79.8, y: 34 },
    { x: 81.8, y: 51.8 },
    { x: 68.4, y: 64.4 },
]

// Show the anniversary illustration from Sept 13th 2026 00:00 until Sept 29th 2026 23:59 UTC (inclusive)
const isAnniversary = computed(() => {
    const now = Date.now()
    const start = Date.UTC(2026, 8, 13, 0, 0, 0)
    const end = Date.UTC(2026, 8, 29, 23, 59, 59, 999)
    return now >= start && now <= end
})

/**
 *  Menu
 */

// The router joins the lobby on the way
function goToLobby() {
    router.push({ name: ROUTES.Lobby })
}

async function startTrainGame() {
    if (core.gameIsStarted) {
        throw new Error(`Game is already started`)
    }

    if (!core.selfDeck) {
        bus.alertWarning(t('mainMenu.deckRequired'))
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

async function startDevFreeTableGame() {
    if (core.gameIsStarted) {
        throw new Error(`Game is already started`)
    }

    if (!core.selfDeck) {
        bus.alertWarning(t('mainMenu.deckRequired'))
        return
    }

    try {
        setupFreeTableGame()
        startGame()
    } catch (error) {
        bus.alertError(tWithError('mainMenu.startError', error))
        if (!(error instanceof InvalidDeck)) {
            logging.captureException(error)
        }
    }
}

async function startPuppeteerGame() {
    if (core.gameIsStarted) {
        throw new Error(`Game is already started`)
    }

    const puppets = await puppeteerModalRef.value?.open()
    if (!puppets) {
        return
    }

    try {
        setupPuppeteerGame(puppets)
        startGame()
    } catch (error) {
        bus.alertError(tWithError('mainMenu.startPuppeteerError', error))
        if (!(error instanceof InvalidDeck)) {
            logging.captureException(error)
        }
    }
}

/**
 *  Engine Game
 */

// A start under way ( the dialogs, the server ) : another click on the button waits for it
let engineStarting = false
// A game a page refresh or a closed browser left running, told under the button
const engineInProgress = ref(engineGameInProgress())

// The seat kept may be of a game the server ended since
onMounted(async () => {
    if (engineInProgress.value) {
        engineInProgress.value = await engineGameStillRuns()
    }
})

async function startEngineGame() {
    if (core.gameIsStarted) {
        throw new Error(`Game is already started`)
    }
    if (engineStarting) {
        return
    }

    engineStarting = true
    try {
        // A game a page refresh left running : taken back, or given up for a new one
        if (await engineGameStillRuns()) {
            const choice = await engineResumeRef.value?.ask()
            if (!choice) {
                return
            }
            if (choice == 'resume') {
                await resumeEngine()
                return
            }
        }

        if (!core.selfDeck) {
            bus.alertWarning(t('mainMenu.deckRequired'))
            return
        }

        await abandonEngineGame()
        if (engineNoticeRef.value) {
            await engineNoticeRef.value.showNotice()
        }

        try {
            const runEngine = await setupEngineGame()
            startGame()
            runEngine()
        } catch (error) {
            bus.alertError(tWithError('mainMenu.startError', error))
            if (!(error instanceof InvalidDeck)) {
                logging.captureException(error)
            }
        }
    } finally {
        engineStarting = false
        engineInProgress.value = engineGameInProgress()
    }
}

async function resumeEngine() {
    try {
        const runEngine = await resumeEngineGame()
        startGame()
        runEngine()
    } catch (error) {
        if (error instanceof EngineGone || error instanceof EngineTaken) {
            bus.alertWarning(translate(error.descriptor))
            return
        }
        bus.alertError(tWithError('mainMenu.engineResumeError', error))
        logging.captureException(error)
    }
}

/**
 *  WebGL Message
 */

const showWebGLBanner = ref(false)
setTimeout(() => {
    showWebGLBanner.value = !hasWebGL()
})

/**
 *  Mobile Message
 */

const showMobileMessage = isMobileDevice && !isCrawler()

/**
 *  Small Screen Message
 */

const showSmallScreenBanner = computed(() => !showMobileMessage && screenTooSmall.value)

/**
 *  Dev helper
 */

if (import.meta.env.VITE_FAST_TRACK_TRAIN_GAME) {
    waitUntil(() => core.resourcesAreReady, 500).then(() => {
        startTrainGame()
    })
}
</script>

<style lang="scss" scoped>
.warning-banner {
    @include flex-center;
    background: $wine-crimson;
    border-bottom: 1px solid $warm-coral;
    padding: 0.5rem 1rem;
    margin: 1rem 0;
    color: $ghost-white;
    font-size: 1.05rem;
    font-weight: 500;
    line-height: 1.4;
    z-index: 850;
    max-width: 750px;
}

#MainMenu {
    @include flex-center-column;
    text-align: center;
}

#WelcomeSignWrapper {
    position: relative;
    line-height: 0;
}

.garland-light {
    position: absolute;
    width: 14px;
    height: 14px;
    transform: translate(-50%, -50%);
    background: radial-gradient(circle, var(--color) 0%, transparent 70%);
    mix-blend-mode: screen;
    pointer-events: none;
    animation: garland-twinkle 4s ease-in-out var(--delay) infinite;
}

@keyframes garland-twinkle {
    0%,
    100% {
        opacity: 0.2;
    }
    50% {
        opacity: 0.7;
    }
}

#WelcomeSign {
    height: 400px;
    width: 400px;

    @media (max-height: 750px) or (max-width: 720px) {
        height: 300px;
        width: 300px;
    }

    &.isAnniversary {
        $fade: radial-gradient(ellipse 65% 85% at center, black 35%, transparent 84%);
        mask-image: $fade;
        -webkit-mask-image: $fade;

        height: 450px;
        width: 450px;
    }
}

// A corner of the button : it takes no room, the label stays centered
.in-progress-tag {
    position: absolute;
    top: 4px;
    right: 8px;
    color: $neon-purple;
    font-size: 0.6rem;
    font-weight: 400;
    letter-spacing: 1px;
}

.main-menu-button {
    width: 350px;
    height: 60px;
    margin-top: 20px;

    background: linear-gradient(145deg, $shadow-grey 0%, $ash-grey 50%, $shadow-grey 100%);
    color: $ghost-white;
    border: 1px solid $royal-purple;
    border-radius: 0.25rem;

    font-size: 16px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;

    cursor: pointer;
    position: relative;
    overflow: hidden;

    box-shadow:
        0 4px 8px rgba(black, 0.6),
        inset 0 1px 0 rgba(white, 0.1),
        0 0 20px rgba($royal-purple, 0.1);

    transition: all 0.3s ease;

    &::before {
        content: '';
        position: absolute;
        top: 0;
        left: -100%;
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba($royal-purple, 0.2), transparent);
        transition: left 0.5s ease;
    }

    &:hover {
        background: linear-gradient(145deg, $ash-grey 0%, $royal-purple 50%, $ash-grey 100%);
        border-color: $neon-purple;
        color: white;
        text-shadow: 0 0 8px rgba($royal-purple, 0.6);

        box-shadow:
            0 6px 12px rgba(black, 0.8),
            inset 0 1px 0 rgba(white, 0.15),
            0 0 20px rgba($royal-purple, 0.3),
            inset 0 0 15px rgba($royal-purple, 0.2);

        &::before {
            left: 100%;
        }
    }

    &:active {
        transform: translateY(0);
        box-shadow:
            0 2px 4px rgba(black, 0.8),
            inset 0 2px 4px rgba(black, 0.3),
            0 0 10px rgba($royal-purple, 0.2);
    }

    &::after {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        right: 2px;
        bottom: 2px;
        border: 1px solid rgba($royal-purple, 0.2);
        border-radius: 6px;
        pointer-events: none;
    }
}

#DarkPackLogo {
    position: absolute;
    bottom: 5px;
    left: 5px;
}

#MobileMessage {
    @include panel;
    margin: 1.5rem 1rem;
    padding: 1rem;
    font-size: 1.1rem;
    line-height: 1.6;
}
</style>
