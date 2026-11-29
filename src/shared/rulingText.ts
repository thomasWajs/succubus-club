import { KrcgId } from '@/shared/types/gateway.ts'

export type RulingSegment =
    | { kind: 'text'; text: string }
    | { kind: 'card'; krcgId: KrcgId; name: string }

// A reference to another card in a ruling : {KRCG_ID|Card Name}
const CARD_REFERENCE = /\{(\d+)\|([^{}|]*)\}/g

/**
 * Splits a ruling text into plain text and references to other cards
 */
export function parseRulingText(text: string): RulingSegment[] {
    const segments: RulingSegment[] = []
    let textStart = 0

    for (const match of text.matchAll(CARD_REFERENCE)) {
        if (match.index > textStart) {
            segments.push({ kind: 'text', text: text.slice(textStart, match.index) })
        }
        segments.push({ kind: 'card', krcgId: match[1], name: match[2] })
        textStart = match.index + match[0].length
    }

    if (textStart < text.length) {
        segments.push({ kind: 'text', text: text.slice(textStart) })
    }
    return segments
}
