import { markRaw } from 'vue'
import { acceptHMRUpdate } from 'pinia'
import { defineOptionStore } from 'pinia-class-transformer'
import { HistoryStore } from '@/shared/state/history/historyStore.ts'
import { joinsUndoGroup } from '@/shared/state/history/logEntries.ts'
import {
    LogDetail,
    LogEntry,
    LogWindowKind,
    LogWindowMarker,
    MutationHistoryEntry,
} from '@/shared/types/history.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { AnyGameMutation } from '@/shared/state/gameMutations.ts'
import { Player } from '@/shared/model/Player.ts'

export class ClientHistoryStore extends HistoryStore {
    get nextCancellableMutation(): MutationHistoryEntry | null {
        // The table of an engine game follows the engine, which has its own undo
        if (useGameStateStore().isEngine) {
            return null
        }

        const players = usePlayersStore()

        // Search for the latest mutation that can be cancelled
        for (let i = this.gameMutations.length - 1; i >= 0; i--) {
            const mutation = this.gameMutations[i]

            // Some mutations are totally ignored for cancels
            if (mutation.isIgnoredForCancel) {
                continue
            }

            // Stop there if mutation is not cancellable
            if (!mutation.isUserCancellable) {
                return null
            }

            // Continue if already cancelled, or already a cancelling mutation
            if (
                mutation.serializedMutation.cancelsMutationId ||
                this.cancelledMutations.has(mutation.id)
            ) {
                continue
            }

            if (mutation.serializedMutation.authorOid != players.selfPlayer?.oid) {
                continue
            }

            // We found a cancellable mutation
            return mutation
        }
        return null
    }

    /**
     * What Undo cancels : the next cancellable mutation, plus the counter changes it's grouped
     * with in the log ( three "-1 pool" clicks are undone together ), or the mutation a silent
     * one completes ( the target arrow and the card played with an action declaration ). Latest
     * first.
     */
    get nextUndoGroup(): MutationHistoryEntry[] {
        const last = this.nextCancellableMutation
        if (!last) {
            return []
        }
        const group = [last]
        const index = this.logEntries.findIndex(entry => entry.mutationId === last.id)
        const cancelledMutations = this.cancelledMutations
        const gameMutationsMap = this.gameMutationsMap

        for (let i = index; i > 0; i--) {
            const entry = this.logEntries[i]
            const previous = this.logEntries[i - 1]
            if (
                previous.mutationId === undefined ||
                !joinsUndoGroup(previous, entry) ||
                cancelledMutations.has(previous.mutationId)
            ) {
                break
            }
            const mutation = gameMutationsMap[previous.mutationId]
            if (
                !mutation?.isUserCancellable ||
                mutation.serializedMutation.authorOid != last.serializedMutation.authorOid
            ) {
                break
            }
            group.push(mutation)
        }
        return group
    }

    addGameMutation(gameMutation: AnyGameMutation) {
        super.addGameMutation(gameMutation, markRaw)
    }

    addLogDetail(entry: LogEntry, detail: LogDetail, groupSuffix?: string) {
        super.addLogDetail(entry, detail, groupSuffix, markRaw)
    }

    undoDecisions(from: number, undo: number) {
        super.undoDecisions(from, undo, markRaw)
    }

    /**
     * The entry the undo of the rules engine sits on, while the user can undo : the latest one the
     * engine's undo has not undone, and that is not itself the way back of an undo ( as SC's undo
     * skips what cancels ). A turn or phase change is a separator, dropped from the log rows when
     * lines follow it : it only counts as the last entry
     */
    get nextEngineUndoEntry(): LogEntry | null {
        if (!useGameStateStore().isEngine || !useEngineStore().pending?.undo) {
            return null
        }
        const isUndoable = (entry: LogEntry) =>
            entry.decision !== undefined &&
            entry.undoneBy === undefined &&
            entry.undoes === undefined
        const last = this.logEntries.at(-1)
        if (last && isUndoable(last)) {
            return last
        }
        return (
            this.logEntries.findLast(
                entry =>
                    isUndoable(entry) &&
                    entry.mutationName !== 'goToTurn' &&
                    entry.mutationName !== 'goToTurnPhase',
            ) ?? null
        )
    }

    // What the rules engine says, by the author of the moment it tells. `window` : the line opens or
    // closes an action, a combat or a referendum
    addEngineText(engineText: string, author: Player, window?: LogWindowMarker) {
        this.addEngineEntry(engineText, author, useGameStateStore(), markRaw, window)
    }

    /**
     * Whether a window of this kind is in progress in the log : the last of its lines that was not
     * undone opened it. For the engine, which tells the start of a referendum only by its state
     */
    isWindowOpen(kind: LogWindowKind): boolean {
        const marker = this.logEntries.findLast(
            entry => entry.window?.kind === kind && entry.undoneBy === undefined,
        )?.window
        return marker?.role === 'start'
    }
}

export const useHistoryStore = defineOptionStore('history', ClientHistoryStore)

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useHistoryStore, import.meta.hot))
}
