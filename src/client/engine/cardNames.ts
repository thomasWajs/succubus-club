import { shallowRef } from 'vue'
import { Card, isCryptId } from '@/shared/model/Card.ts'
import { KrcgId } from '@/shared/types/gateway.ts'
import { gameResources } from '@/shared/registries.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { cardDisplayName } from '@/client/engine/labels.ts'

export type TextSegment = { text: string; krcgId?: KrcgId; isCrypt?: boolean }

const seen = new Map<string, KrcgId>()
const matcher = shallowRef<RegExp | null>(null)

function escape(text: string) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function learnCardNames() {
    let changed = false
    for (const krcgId of Object.values(useGameStateStore().knownCards)) {
        const name = gameResources.cardbase[krcgId]?.name
        if (name && !seen.has(name)) {
            seen.set(name, krcgId)
            changed = true
        }
    }
    if (changed) {
        const names = [...seen.keys()].sort((a, b) => b.length - a.length).map(escape)
        matcher.value = new RegExp(`(?<!\\w)(?:${names.join('|')})(?!\\w)`, 'g')
    }
}

export function forgetCardNames() {
    seen.clear()
    matcher.value = null
}

export function cardSegments(text: string): TextSegment[] {
    const regexp = matcher.value
    if (!regexp) {
        return [{ text }]
    }
    const segments: TextSegment[] = []
    let last = 0
    for (const match of text.matchAll(regexp)) {
        const krcgId = seen.get(match[0])
        if (!krcgId || match.index === undefined) {
            continue
        }
        if (match.index > last) {
            segments.push({ text: text.slice(last, match.index) })
        }
        segments.push({ text: cardDisplayName(krcgId), krcgId, isCrypt: isCryptId(krcgId) })
        last = match.index + match[0].length
    }
    if (last < text.length) {
        segments.push({ text: text.slice(last) })
    }
    return segments
}

export function cardWithId(krcgId: KrcgId): Card | undefined {
    const gameState = useGameStateStore()
    for (const [oid, known] of Object.entries(gameState.knownCards)) {
        if (known == krcgId && gameState.cards[oid as keyof typeof gameState.cards]) {
            return gameState.cards[oid as keyof typeof gameState.cards]
        }
    }
    return undefined
}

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
