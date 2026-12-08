/**
 * What the projection finds on the table without scanning it : a card by its copy and the other
 * way round, and the places of the last view by what the options name them with.
 */

import type { CardOid } from '@/shared/types/model.ts'
import type { Copy } from '@/client/engine/types.ts'
import { Placement, Spot } from '@/client/engine/projection/placements.ts'

// The cards of the table by their copy, and the copy of a card
export class CopyIndex {
    private byCopy = new Map<Copy, CardOid>()
    private byOid = new Map<CardOid, Copy>()

    get(copy: Copy): CardOid | undefined {
        return this.byCopy.get(copy)
    }

    has(copy: Copy): boolean {
        return this.byCopy.has(copy)
    }

    copyOf(oid: CardOid): Copy | undefined {
        return this.byOid.get(oid)
    }

    set(copy: Copy, oid: CardOid) {
        this.byCopy.set(copy, oid)
        this.byOid.set(oid, copy)
    }

    delete(copy: Copy) {
        const oid = this.byCopy.get(copy)
        if (oid !== undefined) {
            this.byOid.delete(oid)
        }
        this.byCopy.delete(copy)
    }

    keys(): IterableIterator<Copy> {
        return this.byCopy.keys()
    }

    [Symbol.iterator](): IterableIterator<[Copy, CardOid]> {
        return this.byCopy[Symbol.iterator]()
    }
}

const inHand = (at: Placement) => at.spot == Spot.Stack && at.region.is.hand

// The copies in a hand, or stored on a card, that are the same card : the engine offers one choice
// for them all
function groupKey(at: Placement, id: number): string {
    return `${at.region.oid}|${at.spot}|${at.host ?? ''}|${id}`
}

// The places of a view by the ways an option names them, each read once for the whole view. A
// place that several answer to is the first of them, as the view lists them
export class PlacementIndex {
    private groups = new Map<string, Copy[]>()
    private inHands = new Map<string, Copy>()
    private heldBy = new Map<string, Copy>()
    private uncontrolled = new Map<string, Copy>()
    private placements: Map<Copy, Placement>

    constructor(placements: Map<Copy, Placement>) {
        this.placements = placements
        for (const [copy, at] of placements) {
            const id = at.card.id
            if (at.spot == Spot.Uncontrolled) {
                this.first(this.uncontrolled, `${at.player.oid}|${at.rank}`, copy)
            }
            if (id === null || id === undefined) {
                continue
            }
            if (inHand(at)) {
                this.first(this.inHands, `${at.player.oid}|${id}`, copy)
            } else if (at.spot == Spot.Stored) {
                this.first(this.heldBy, `${at.host ?? ''}|${id}`, copy)
            } else {
                continue
            }
            const key = groupKey(at, id)
            const group = this.groups.get(key)
            if (group) {
                group.push(copy)
            } else {
                this.groups.set(key, [copy])
            }
        }
    }

    private first(map: Map<string, Copy>, key: string, copy: Copy) {
        if (!map.has(key)) {
            map.set(key, copy)
        }
    }

    // A card of the player's hand, by its id
    inHand(playerOid: string, id: number | null | undefined): Copy | undefined {
        return id == null ? undefined : this.inHands.get(`${playerOid}|${id}`)
    }

    // A card stored on another, by its id
    storedOn(host: Copy, id: number | null | undefined): Copy | undefined {
        return id == null ? undefined : this.heldBy.get(`${host}|${id}`)
    }

    // An uncontrolled vampire of a player by its place
    uncontrolledAt(playerOid: string, rank: number): Copy | undefined {
        return this.uncontrolled.get(`${playerOid}|${rank}`)
    }

    // The copies the same as this one, itself included, when it is in a hand or stored on a card
    alike(copy: Copy): Copy[] {
        const at = this.placements.get(copy)
        const id = at?.card.id
        if (!at || id === null || id === undefined || (!inHand(at) && at.spot != Spot.Stored)) {
            return []
        }
        return this.groups.get(groupKey(at, id)) ?? []
    }
}
