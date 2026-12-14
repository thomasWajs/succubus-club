import { acceptHMRUpdate, defineStore } from 'pinia'
import type {
    EngineChip,
    EngineCombat,
    EngineDecision,
    EngineLooked,
    EngineStagingSource,
} from '@/client/engine/types.ts'
import type { ReferendumStep, Window } from '@/client/engine/api.ts'
import type { I18NMessage } from '@/shared/i18n/message.ts'
import type { KrcgId } from '@/shared/types/gateway.ts'
import type { CardOid } from '@/shared/types/model.ts'
import type { VoteCount } from '@/shared/types/state.ts'

const NOTICE_DURATION = 4000
let noticeTimeout: ReturnType<typeof setTimeout> | undefined

export const useEngineStore = defineStore('engine', {
    state: () => ({
        pending: null as EngineDecision | null,
        // The decision just answered, kept for a moment after it is no more pending ( see
        // heldPending.ts )
        held: null as EngineDecision | null,
        // A message, not its text : the language can change while it stays on screen
        status: null as I18NMessage | null,
        // Why the game stopped, when it did : shown until the game is left
        failure: null as I18NMessage | null,
        // The game is only paused ( its idle time passed ) : the user can take it back
        paused: false,
        rejoining: false,
        staging: null as number[] | null,
        // Where the choice under way started, read while it is staged
        stagingSource: null as EngineStagingSource | null,
        result: null as number[] | null,
        terms: [] as string[],
        referendumText: '',
        // Where the referendum under way is : its terms are chosen, then its votes cast
        referendumStep: null as ReferendumStep | null,
        // The minion calling it, else its card : what its terms are shown from
        referendumSource: null as CardOid | null,
        // The votes standing in the referendum under way, and the ballots of its priscii
        // subreferendum, as the engine counts them ( its multipliers and coalitions included )
        referendumTally: null as VoteCount | null,
        referendumBallots: null as VoteCount | null,
        looked: null as EngineLooked | null,
        limbo: [] as string[],
        chips: {} as Record<string, EngineChip[]>,
        transfers: null as number | null,
        // The most transfers there were in the influence phase under way : what the spent ones are
        // told from ( the engine only says how many are left )
        transfersTotal: null as number | null,
        // The user declined to be offered the paths a Sabbat vampire may follow, until the end of
        // this game
        pathsDeclined: false,
        inCombat: false,
        // The combat under way after the last step, whoever took it : it stays while the engine
        // plays on, between two decisions of the user's
        combat: null as EngineCombat | null,
        // The step the combat is at : the last window asked that is one of them. It is kept while
        // the engine plays on ( no decision asked ), until the combat ends ( see setCombat )
        combatWindow: null as Window | null,
        // The cards named in the texts of the game so far, by their English name : what a text is
        // cut at to show them as cards ( see cardNames.ts )
        cardNames: {} as Record<string, KrcgId>,
        notice: null as I18NMessage | null,
        // The game waits for the user to go on, at the end of an action ( see holdScene )
        holding: false,
        // While it waits : the decision that comes next can be undone, so the user can go back from
        // the wait
        holdUndo: false,
        // The decision just answered is asked again under the user's new settings, the table
        // unchanged : what is drawn from it stays as it was until the new one comes ( see
        // engineShownPending )
        reasking: false,
    }),
    actions: {
        setCombat(combat: EngineCombat | null) {
            this.combat = combat
            if (!combat) {
                this.combatWindow = null
            }
        },
        tellNotice(message: I18NMessage) {
            this.notice = message
            clearTimeout(noticeTimeout)
            noticeTimeout = setTimeout(() => (this.notice = null), NOTICE_DURATION)
        },
        clearNotice() {
            this.notice = null
            clearTimeout(noticeTimeout)
        },
    },
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useEngineStore, import.meta.hot))
}
