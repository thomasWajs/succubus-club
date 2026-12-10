import type { EnginePosition } from '@/client/engine/types.ts'

// The seat of the game under way, kept for the tab : a page refreshed joins it again
const SEAT_STORAGE_KEY = 'engine-seat'

// The seats' names as the table shows them, the bots titled by the decks the server dealt them :
// the server knows only the names the spec sent. The cards in play where the user left them : the
// server knows no coordinates
export type Seat = {
    game: string
    token: string
    names?: string[]
    positions?: EnginePosition[]
}

export function savedEngineSeat(): Seat | null {
    try {
        const saved = sessionStorage.getItem(SEAT_STORAGE_KEY)
        return saved ? (JSON.parse(saved) as Seat) : null
    } catch {
        return null
    }
}

export function saveSeat(seat: Seat) {
    try {
        sessionStorage.setItem(SEAT_STORAGE_KEY, JSON.stringify(seat))
    } catch {
        // No storage ( a private window ) : a refresh loses the game
    }
}

// Only a game still kept : a seat forgotten is not brought back
export function saveSeatPositions(game: string, positions: EnginePosition[]) {
    const seat = savedEngineSeat()
    if (seat?.game == game) {
        saveSeat({ ...seat, positions })
    }
}

// Only this game's : another may have started since
export function forgetSeat(game: string) {
    try {
        if (savedEngineSeat()?.game == game) {
            sessionStorage.removeItem(SEAT_STORAGE_KEY)
        }
    } catch {
        // No storage
    }
}
