import type { Card } from '@/shared/model/Card.ts'
import { useGameBusStore } from '@/client/store/bus.ts'

export function hoverEngineCard(card: Card | null | undefined, canView?: boolean) {
    const gameBus = useGameBusStore()
    gameBus.hoveredCard = card ?? null
    if (card) {
        gameBus.setCloseUpCard(card, { canView })
    } else {
        gameBus.assignPinnedCloseUpCard()
    }
}

export function pinEngineCard(card: Card | undefined) {
    if (card) {
        useGameBusStore().setCloseUpCard(card, { canView: true, pinned: true, flash: true })
    }
}
