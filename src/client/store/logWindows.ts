import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, shallowRef, watch } from 'vue'
import { useHistoryStore } from '@/client/store/history.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import {
    buildLogRows,
    LogRow,
    reuseLogRows,
    WindowRow,
} from '@/client/ui/ingame/rightColumn/log/logRows.ts'
import { cardShortName } from '@/client/ui/ingame/rightColumn/log/logText.ts'
import type { I18NMessage } from '@/shared/i18n/message.ts'
import { declarationTitleMessage } from '@/shared/state/history/mutationLog.ts'
import { LogEntry } from '@/shared/types/history.ts'

/**
 * The rows of the log, and the window the panel under the log shows : the one in progress, or the
 * one that just ended while the bots play
 */
export const useLogWindowsStore = defineStore('logWindows', () => {
    const history = useHistoryStore()
    const gameState = useGameStateStore()
    const engine = useEngineStore()

    const rows = computed<LogRow[]>(previousRows =>
        reuseLogRows(previousRows, buildLogRows(history.logEntries, history.cancelledMutations)),
    )

    // In progress for the log, and for the game too : a log that lost the end of a window ( a game
    // left mid-action ) does not show it in progress for ever
    function isLive(window: WindowRow): boolean {
        if (!window.open) {
            return false
        }
        if (window.windowKind === 'action') {
            return gameState.action !== null
        }
        if (window.windowKind === 'referendum') {
            return gameState.referendum !== null
        }
        return engine.combat !== null
    }

    // The window in progress that started last : an action first, its combat and referendum
    // show inside it
    const liveWindow = computed(
        () =>
            rows.value.findLast((row): row is WindowRow => row.kind === 'window' && isLive(row)) ??
            null,
    )

    // The window that ended while the bots play : the panel keeps it, so it does not close and open
    // again between two actions. It goes at the next decision of the user's, when a pause ends, or
    // when another window takes its place. Only in a game run by the engine, which has bots to wait
    // on
    const lingeringHead = shallowRef<LogEntry | null>(null)

    watch(
        [liveWindow, () => engine.pending !== null, () => engine.holding, () => gameState.isEngine],
        ([live, isWaitingForUser, isHolding, isEngine], [wasLive, , wasHolding]) => {
            if (live || isWaitingForUser || !isEngine || (wasHolding && !isHolding)) {
                lingeringHead.value = null
            } else if (wasLive) {
                lingeringHead.value = wasLive.head.entries[0]
            }
        },
    )

    const lingeringWindow = computed(() => {
        const head = lingeringHead.value
        if (head === null || engine.pending !== null) {
            return null
        }
        return (
            rows.value.find(
                (row): row is WindowRow => row.kind === 'window' && row.head.entries[0] === head,
            ) ?? null
        )
    })

    // What the panel shows : the window in progress, else the one that just ended
    const panelWindow = computed(() => liveWindow.value ?? lingeringWindow.value)

    // What the last action is ( "Belinde bleeds" ), kept once it is over for the window that lingers
    const actionTitle = shallowRef<I18NMessage | null>(null)

    watch(
        () => {
            const minionAction = gameState.action?.minionAction
            return minionAction ?
                    declarationTitleMessage(minionAction, cardShortName(minionAction.actingMinion))
                :   null
        },
        title => {
            if (title) {
                actionTitle.value = title
            }
        },
        { immediate: true },
    )

    // The window is in the panel, not in the log
    function isInPanel(window: WindowRow): boolean {
        return isLive(window) || lingeringWindow.value?.head.entries[0] === window.head.entries[0]
    }
    return { rows, isLive, isInPanel, panelWindow, actionTitle }
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useLogWindowsStore, import.meta.hot))
}
