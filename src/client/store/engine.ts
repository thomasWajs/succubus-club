import { acceptHMRUpdate, defineStore } from 'pinia'
import type { OptionView, Zone } from '@/client/engine/api.ts'
import type { EngineChip, EngineDecision } from '@/client/engine/types.ts'
import type { I18NMessage } from '@/shared/i18n/message.ts'

const NOTICE_DURATION = 4000
let noticeTimeout: ReturnType<typeof setTimeout> | undefined

export const useEngineStore = defineStore('engine', {
    state: () => ({
        pending: null as EngineDecision | null,
        // A message, not its text : the language can change while it stays on screen
        status: null as I18NMessage | null,
        rejoining: false,
        staging: null as number[] | null,
        result: null as number[] | null,
        terms: [] as string[],
        referendumText: '',
        played: [] as { decision: number; player: string; text: string; option: OptionView }[],
        looked: null as {
            seat: number
            zone: Zone | null
            own: boolean
            cards: number[]
        } | null,
        limbo: [] as string[],
        chips: {} as Record<string, EngineChip[]>,
        bleed: null as number | null,
        transfers: null as number | null,
        inCombat: false,
        notice: null as I18NMessage | null,
    }),
    actions: {
        tellNotice(message: I18NMessage) {
            this.notice = message
            clearTimeout(noticeTimeout)
            noticeTimeout = setTimeout(() => (this.notice = null), NOTICE_DURATION)
        },
    },
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useEngineStore, import.meta.hot))
}
