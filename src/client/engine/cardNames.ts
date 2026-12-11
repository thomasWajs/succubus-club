import { shallowRef } from 'vue'
import { Card, isCryptId } from '@/shared/model/Card.ts'
import { KrcgId } from '@/shared/types/gateway.ts'
import { gameResources } from '@/shared/registries.ts'
import { DisciplineCode, DisciplineLevel } from '@/shared/const/model.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { cardDisplayName } from '@/client/engine/labels.ts'
import type { EngineTextSegment } from '@/client/engine/types.ts'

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

const DISCIPLINE_MARKER = /\[([A-Za-z]{3})\]/g

/**
 * A text cut at its Discipline markers ( [obf] inferior, [OBF] superior ), the card names of the
 * rest told. Any other bracketed word ( [COMBAT] ) stays in the text
 */
export function cardSegments(text: string): EngineTextSegment[] {
    const segments: EngineTextSegment[] = []
    let last = 0
    for (const match of text.matchAll(DISCIPLINE_MARKER)) {
        const code = match[1]
        const discipline = DisciplineCode[code.toLowerCase()]
        if (!discipline || match.index === undefined) {
            continue
        }
        segments.push(...nameSegments(text.slice(last, match.index)))
        const level =
            code == code.toUpperCase() ? DisciplineLevel.SUPERIOR : DisciplineLevel.INFERIOR
        segments.push({ text: match[0], use: { discipline, level } })
        last = match.index + match[0].length
    }
    segments.push(...nameSegments(text.slice(last)))
    return segments
}

function nameSegments(text: string): EngineTextSegment[] {
    if (!text) {
        return []
    }
    const regexp = matcher.value
    if (!regexp) {
        return [{ text }]
    }
    const segments: EngineTextSegment[] = []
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
