import type { Copy, EngineLayout, EnginePosition } from '@/client/engine/types.ts'

// The seat of the game under way, kept for the browser : a page refreshed, or a browser reopened,
// joins it again. The tabs share it, so one of them owns it at a time ( see StoredSeat )
const SEAT_STORAGE_KEY = 'engine-seat'

// The cards in play where the user left them, and the hand in the order they left it : the server
// knows no coordinates, and keeps the hand in its own order
export type Seat = {
    game: string
    token: string
    positions?: EnginePosition[]
    hand?: Copy[]
}

// The tab that joined the game last owns the seat : the others, taken over by it, no longer write
// it ( a late save would put their old positions back, a game left would forget the seat the owner
// plays ). The server has the seat play on one connection only, so the owner is the tab playing
type StoredSeat = Seat & { owner?: string }

// What tells this tab from the others, new at each page load
const TAB = Math.random().toString(36).slice(2)

function readSeat(): StoredSeat | null {
    try {
        const saved = localStorage.getItem(SEAT_STORAGE_KEY)
        return saved ? (JSON.parse(saved) as StoredSeat) : null
    } catch {
        return null
    }
}

function writeSeat(seat: StoredSeat) {
    try {
        localStorage.setItem(SEAT_STORAGE_KEY, JSON.stringify(seat))
    } catch {
        // No storage ( a private window ) : a refresh loses the game
    }
}

function removeSeat() {
    try {
        localStorage.removeItem(SEAT_STORAGE_KEY)
    } catch {
        // No storage
    }
}

export function savedEngineSeat(): Seat | null {
    const seat = readSeat()
    return seat ?
            { game: seat.game, token: seat.token, positions: seat.positions, hand: seat.hand }
        :   null
}

// What the user arranged at the table of a seat kept, if anything
export function savedLayout(seat: Seat): EngineLayout | null {
    return seat.positions || seat.hand ?
            { positions: seat.positions ?? [], hand: seat.hand ?? [] }
        :   null
}

// The seat joined by this tab : it owns it from now on
export function claimSeat(seat: Seat) {
    writeSeat({ ...seat, owner: TAB })
}

// Only by the owner, and for a game still kept : a seat forgotten is not brought back
export function saveSeatLayout(game: string, layout: EngineLayout) {
    const seat = readSeat()
    if (seat?.game == game && seat.owner == TAB) {
        writeSeat({ ...seat, positions: layout.positions, hand: layout.hand })
    }
}

// The game left by the tab playing it ( another may be playing it now )
export function releaseSeat(game: string) {
    const seat = readSeat()
    if (seat?.game == game && seat.owner == TAB) {
        removeSeat()
    }
}

// The game over, gone or given up, which is so for every tab. Only this game's : another may have
// started since
export function forgetSeat(game: string) {
    if (readSeat()?.game == game) {
        removeSeat()
    }
}
