import { acceptHMRUpdate, defineStore } from 'pinia'

// The heads-ups the user dismissed, kept in the browser : each is shown until it is, once. They
// come one at a time, in the order of this list : a heads-up waits for the ones before it

export const HEADS_UPS = ['manual'] as const
export type HeadsUpId = (typeof HEADS_UPS)[number]

const STORAGE_KEYS: Record<HeadsUpId, string> = {
    manual: 'manual-headsup-dismissed',
}

function isStoredDismissed(id: HeadsUpId): boolean {
    return localStorage.getItem(STORAGE_KEYS[id]) == 'true'
}

export const useHeadsUpsStore = defineStore('headsUps', {
    state: () => ({
        dismissed: {
            manual: isStoredDismissed('manual'),
        } as Record<HeadsUpId, boolean>,
    }),
    getters: {
        // Not dismissed yet, and every heads-up before it is
        isDue(): (id: HeadsUpId) => boolean {
            return id => {
                const before = HEADS_UPS.slice(0, HEADS_UPS.indexOf(id))
                return !this.dismissed[id] && before.every(other => this.dismissed[other])
            }
        },
    },
    actions: {
        dismiss(id: HeadsUpId) {
            this.dismissed[id] = true
            localStorage.setItem(STORAGE_KEYS[id], 'true')
        },
    },
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useHeadsUpsStore, import.meta.hot))
}
