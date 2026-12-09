/**
 * The server's events told as steps for the driver : a step is a decision taken and what it did up
 * to the next decision, the message's view the table after all of it. Knows nothing of sockets or
 * of what was answered : the messages in, the steps out.
 */

import type { Event, OptionView, TableView } from '@/client/engine/api.ts'
import type { EngineDecidedOut, EngineOut, EngineRanOut } from '@/client/engine/types.ts'

// Events told since the last step given out, and whether an action ended among them
export type Told = { events: Event[]; actionEnded: boolean }

export class Stepper {
    // The table as the last message leaves it
    view: TableView | null = null
    // Events told since the last step given out
    private told: Told = { events: [], actionEnded: false }
    // An action under way, from its `action_starts` to its `action_ends` ( a view may be past them ) ;
    // from the view where no events tell it : the game joined, a position an undo went back to
    private acting = false
    private undone = false

    // The table the game was joined at
    join(view: TableView) {
        this.view = view
        this.acting = !!view.action
    }

    // The table a decision or the end comes with
    table(view: TableView) {
        this.view = view
        this.settle(view)
    }

    // What was told, to go with the step the caller makes of it
    take(): Told {
        const taken = this.told
        this.told = { events: [], actionEnded: false }
        return taken
    }

    // The run before a decision comes in a step of its own, with the table as that decision finds it
    ran(view: TableView): EngineRanOut {
        return { type: 'ran', ...this.take(), view }
    }

    // A position an undo went back to tells whether an action is under way
    private settle(view: TableView) {
        if (this.undone) {
            this.acting = !!view.action
            this.undone = false
        }
    }

    // One message's events as steps. `reset` when an undo is among them : the steps told before are
    // void, the caller drops those it kept, and `undoneTo` is the decision it went back to. Without
    // a view ( before the user's own decision ) the events after the last step are told with the
    // next decision. Null before the table is joined
    events(
        events: Event[],
        view: TableView | null | undefined,
    ): { steps: EngineOut[]; reset: boolean; undoneTo?: number } | null {
        if (view) {
            this.view = view
        }
        // The table as the message leaves it
        const table = this.view
        if (!table) {
            return null
        }
        let steps: EngineOut[] = []
        let reset = false
        let undoneTo: number | undefined
        // Where the events go : the step being told, else what the next message will carry
        let into: Told = this.told
        let stepped = false
        for (const e of events) {
            if (e.kind == 'undone') {
                steps = []
                reset = true
                undoneTo = e.to
                this.told = into = { events: [], actionEnded: false }
                this.undone = true
                stepped = false
                continue
            }
            if (e.kind == 'decided' || e.kind == 'auto_passed') {
                const choice: OptionView =
                    e.kind == 'decided' ?
                        { ...e.choice, text: e.text ?? e.choice.text ?? '' }
                    :   { index: 0, kind: 'pass', text: 'Pass' }
                const declares =
                    choice.kind == 'take_action' ||
                    (choice.effects ?? []).some(
                        effect => effect.kind == 'action' && !!effect.action,
                    )
                const step: EngineDecidedOut = {
                    type: 'decided',
                    decision: e.decision,
                    seat: e.seat,
                    window: e.window,
                    choice,
                    events: [],
                    actionEnded: false,
                    duringAction: this.acting || declares,
                    view: table,
                }
                steps.push(step)
                into = step
                stepped = true
                continue
            }
            if (e.kind == 'action_starts') {
                this.acting = true
            }
            if (e.kind == 'action_ends') {
                this.acting = false
                into.actionEnded = true
            }
            into.events.push(e)
        }
        if (!stepped && view) {
            steps.push(this.ran(view))
        }
        if (view) {
            this.settle(view)
        }
        return { steps, reset, undoneTo }
    }
}
