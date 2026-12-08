import type { CatalogDeck } from '@/client/engine/api.ts'
import { EngineUnreachable } from '@/client/engine/host/errors.ts'
import { isCryptId } from '@/shared/model/Card.ts'

// The engine server : engine.krcg.org, or another one in development ( a local zvtes-server )
export const ENGINE_SERVER = import.meta.env.VITE_ENGINE_SERVER ?? 'https://engine.krcg.org'

// The decks the engine ships, each with what it is ( a preconstructed deck, a tournament winner )
export async function engineCatalog(): Promise<CatalogDeck[]> {
    const res = await fetch(`${ENGINE_SERVER}/catalog/decks`)
    if (!res.ok) {
        throw new EngineUnreachable(res.status)
    }
    return res.json()
}

// The library cards the engine plays, by name ( `GET /cards`, its crypt cards left out ) : what a
// play naming a card answers ( a `name_card` option ). Fetched once
let libraryCards: Promise<{ id: number; name: string }[]> | null = null
export function engineLibraryCards(): Promise<{ id: number; name: string }[]> {
    libraryCards ??= fetch(`${ENGINE_SERVER}/cards`).then(async res => {
        if (!res.ok) {
            throw new EngineUnreachable(res.status)
        }
        const cards: [number, string][] = await res.json()
        return cards.filter(([id]) => !isCryptId(id)).map(([id, name]) => ({ id, name }))
    })
    libraryCards.catch(() => (libraryCards = null))
    return libraryCards
}
