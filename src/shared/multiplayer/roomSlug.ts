/**
 * Readable form of a room name, used in join links ( /join/<slug> ) and to match them back
 * to a room : "Bob's game" -> "Bobs-game", "Café Noir" -> "Cafe-Noir".
 * Keeps letters and digits of any script, drops accents and apostrophes, and turns every
 * other run of characters into a single dash. Empty when the name has no letter or digit.
 */
export function roomSlug(name: string): string {
    return name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/['’]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
}

// Two names share a join link. Case-insensitive, and an empty slug never matches.
export function isSameRoomSlug(nameA: string, nameB: string): boolean {
    const slugA = roomSlug(nameA).toLowerCase()
    return slugA !== '' && slugA === roomSlug(nameB).toLowerCase()
}
