import { acceptHMRUpdate, defineStore } from 'pinia'
import type { PromptMode } from '@/client/engine/api.ts'
import type { EnginePrompting } from '@/client/engine/prompting.ts'

// The user's own settings for the engine games. Most are kept in the browser : they outlive a game
// and are the same for the next one. The windows passed in ( a block attempt, a card that could be
// canceled ) hold for one game, and are off again at the start of the next. The prompt mode and the
// windows are the engine's own : they are told to the engine, at the start of a game and when they
// change

export const ENGINE_BOT_SPEEDS = ['instant', 'fast', 'moderate', 'slow'] as const
export type EngineBotSpeed = (typeof ENGINE_BOT_SPEEDS)[number]

const DEFAULT_SPEED: EngineBotSpeed = 'moderate'
const DEFAULT_PROMPT_MODE: PromptMode = 'smart'

const SPEED_KEY = 'engine-bot-speed'
const PAUSE_KEY = 'engine-pause-after-actions'
const PROMPT_MODE_KEY = 'engine-prompt-mode'
const BOX_COLLAPSED_KEY = 'engine-settings-box-collapsed'

function loadSpeed(): EngineBotSpeed {
    const stored = localStorage.getItem(SPEED_KEY)
    return ENGINE_BOT_SPEEDS.find(speed => speed == stored) ?? DEFAULT_SPEED
}

function loadPromptMode(): PromptMode {
    const stored = localStorage.getItem(PROMPT_MODE_KEY)
    return stored == 'all' || stored == 'smart' ? stored : DEFAULT_PROMPT_MODE
}

export const useEngineSettingsStore = defineStore('engineSettings', {
    state: () => ({
        // How long the game rests on what a bot did, before the next step
        speed: loadSpeed(),
        // Whether the game waits for the user at the end of an action, a combat or a referendum
        pauseAfterActions: localStorage.getItem(PAUSE_KEY) == 'true',
        // `smart` : the engine leaves out what is of no use at the moment, and passes for the user
        // when there is no other choice. `all` : it asks at every moment, with every legal option
        promptMode: loadPromptMode(),
        // The engine passes for the user at every block attempt, and at every chance to cancel a
        // card played, in the game under way only
        dontBlock: false,
        dontCancel: false,
        // The box of these settings on the table, folded into the right column. Open by default
        boxCollapsed: localStorage.getItem(BOX_COLLAPSED_KEY) == 'true',
    }),
    getters: {
        prompting: (state): EnginePrompting => ({
            promptMode: state.promptMode,
            dontBlock: state.dontBlock,
            dontCancel: state.dontCancel,
        }),
    },
    actions: {
        setSpeed(speed: EngineBotSpeed) {
            this.speed = speed
            localStorage.setItem(SPEED_KEY, speed)
        },
        setPauseAfterActions(pause: boolean) {
            this.pauseAfterActions = pause
            localStorage.setItem(PAUSE_KEY, String(pause))
        },
        setPromptMode(mode: PromptMode) {
            this.promptMode = mode
            localStorage.setItem(PROMPT_MODE_KEY, mode)
        },
        setDontBlock(dontBlock: boolean) {
            this.dontBlock = dontBlock
        },
        setDontCancel(dontCancel: boolean) {
            this.dontCancel = dontCancel
        },
        // A game starts : the windows passed in are off, or are what the engine holds when the
        // game is taken back after a page refresh
        startGame(held?: Pick<EnginePrompting, 'dontBlock' | 'dontCancel'>) {
            this.dontBlock = held?.dontBlock ?? false
            this.dontCancel = held?.dontCancel ?? false
        },
        setBoxCollapsed(collapsed: boolean) {
            this.boxCollapsed = collapsed
            localStorage.setItem(BOX_COLLAPSED_KEY, String(collapsed))
        },
    },
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useEngineSettingsStore, import.meta.hot))
}
