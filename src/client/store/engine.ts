import { acceptHMRUpdate, defineStore } from 'pinia'
import type { Allocation, OptionView, VoteTotals, Window, Zone } from '@/client/engine/api.ts'
import type { EngineChip } from '@/client/engine/labels.ts'
import type { Message } from '@/shared/i18n/message.ts'

type EngineDecision = {
    decision: number
    seat: number
    window: Window
    options: OptionView[]
    prompt?: string | null
    undo: boolean
    allocation?: Allocation | null
    votes?: VoteTotals | null
    combat: EngineCombat | null
    decline: boolean
}

export type EngineCombat = {
    minions: [string, string]
    involved: boolean
    round: number
    range: string
    sides: EngineCombatSideView[]
}

export type EngineCombatSideView = {
    name: string
    own: boolean
    strike?: string
    second?: string
    secondStrike?: string
    maneuvers: number
    presses: number
}

const NOTICE_DURATION = 4000
let noticeTimeout: ReturnType<typeof setTimeout> | undefined

export const useEngineStore = defineStore('engine', {
    state: () => ({
        pending: null as EngineDecision | null,
        // A message, not its text : the language can change while it stays on screen
        status: null as Message | null,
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
        notice: null as Message | null,
    }),
    actions: {
        tellNotice(message: Message) {
            this.notice = message
            clearTimeout(noticeTimeout)
            noticeTimeout = setTimeout(() => (this.notice = null), NOTICE_DURATION)
        },
    },
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useEngineStore, import.meta.hot))
}
