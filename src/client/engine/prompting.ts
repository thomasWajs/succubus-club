import type { PromptMode, Settings, SettingsPatch, StopMode, Window } from '@/client/engine/api.ts'

// How the engine prompts the user's seat : its prompt mode, and the windows it passes in for them
// ( the engine's `stops` ). The user's choices are kept in the engineSettings store, the engine
// holds its own copy : it is told again when they differ

export type EnginePrompting = {
    promptMode: PromptMode
    // Passes at every block attempt, whatever the cards in hand
    dontBlock: boolean
    // Passes at every chance to cancel a card played, whatever the cards in hand
    dontCancel: boolean
}

const BLOCK_WINDOW: Window = 'action_block'
const CANCEL_WINDOW: Window = 'card_as_played'

// What the engine holds for a seat, from the settings it told
export function promptingOf(settings: Settings | undefined): EnginePrompting {
    return {
        promptMode: settings?.prompt_mode ?? 'all',
        dontBlock: settings?.stops?.[BLOCK_WINDOW] == 'auto_pass',
        dontCancel: settings?.stops?.[CANCEL_WINDOW] == 'auto_pass',
    }
}

export function samePrompting(a: EnginePrompting, b: EnginePrompting): boolean {
    return (
        a.promptMode == b.promptMode && a.dontBlock == b.dontBlock && a.dontCancel == b.dontCancel
    )
}

// The settings of a seat at the start of a game : a window not listed follows the prompt mode
export function promptingSettings(prompting: EnginePrompting): Settings {
    const stops: Record<string, StopMode> = {}
    if (prompting.dontBlock) {
        stops[BLOCK_WINDOW] = 'auto_pass'
    }
    if (prompting.dontCancel) {
        stops[CANCEL_WINDOW] = 'auto_pass'
    }
    return { prompt_mode: prompting.promptMode, stops }
}

// The change that brings the engine's settings to these, during a game : a window put back to
// `null` follows the prompt mode again
export function promptingPatch(prompting: EnginePrompting): SettingsPatch {
    return {
        prompt_mode: prompting.promptMode,
        stops: {
            [BLOCK_WINDOW]: prompting.dontBlock ? 'auto_pass' : null,
            [CANCEL_WINDOW]: prompting.dontCancel ? 'auto_pass' : null,
        },
    }
}
