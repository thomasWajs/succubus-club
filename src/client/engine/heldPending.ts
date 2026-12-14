/**
 * The decision the user has just answered, shown for a moment more.
 *
 * Between an answer and the next decision the engine has none pending : what is drawn from it
 * ( undo, pass, their labels ) would go off and back on within a few frames, a flash. Those draw
 * from this instead : an answer sent changes nothing there until the grace is over, which only a
 * wait for another seat ( a bot playing ) outlasts. What is done with a click still reads the
 * pending decision itself, so nothing is answered twice.
 */
import { effectScope, watch } from 'vue'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineDecision } from '@/client/engine/types.ts'
import type { OptionView } from '@/client/engine/api.ts'

const GRACE = 400

let started = false

function start() {
    started = true
    const engine = useEngineStore()
    let timeout: ReturnType<typeof setTimeout> | undefined
    // Not tied to the component that asked first
    effectScope(true).run(() =>
        watch(
            [() => engine.pending, () => engine.reasking],
            ([pending, reasking]) => {
                clearTimeout(timeout)
                if (pending) {
                    engine.held = pending
                } else if (!reasking) {
                    // Not while the decision is asked again : it is held as long as that takes
                    timeout = setTimeout(() => (engine.held = null), GRACE)
                }
            },
            { immediate: true },
        ),
    )
}

export function engineHeldPending(): EngineDecision | null {
    if (!started) {
        start()
    }
    return useEngineStore().held
}

/**
 * The decision that is drawn ( the table's glow, the panel of its choices ) : the pending one, and
 * the one just answered when the table is not to change before the next one : in the influence
 * phase while its transfers go on ( each "+1 influence" is answered, then asked again ), and when
 * the user's settings made the engine ask it again. Else the vampires, the crypt, the dimmed cards
 * and the choices would go dark for a moment in between. What is drawn from it is not to be clicked
 * while there is no pending decision.
 */
export function engineShownPending(): EngineDecision | null {
    const engine = useEngineStore()
    if (engine.pending) {
        return engine.pending
    }
    const decision = engineHeldPending()
    if (!decision) {
        return null
    }
    return (
            engine.reasking ||
                (decision.window == 'influence_transfers' && engine.transfers !== null)
        ) ?
            decision
        :   null
}

// What the pass button shows : the option that passes the decision, held
export function engineHeldPassOption(): OptionView | undefined {
    return engineHeldPending()?.options.find(option => option.kind == 'pass')
}
