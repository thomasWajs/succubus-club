import { hasMessage, tDynamic } from '@/client/i18n/index.ts'
import { type TermCategory, termId } from '@/shared/i18n/termKey.ts'

/**
 * The names of the game's closed sets ( clans, titles, disciplines, card types... ) in the
 * language of the interface. The data keeps the English value, which is the identity used by the
 * game logic and the card base : only the display goes through the catalog, under
 * `terms.<category>.<slug of the value>`.
 *
 * A value the catalog doesn't know is shown as it is, and a combined value such as
 * `Gangrel/Gangrel antitribu` is translated part by part.
 */

export type { TermCategory }

function translatePart(category: TermCategory, value: string): string {
    const id = termId(category, value)
    return hasMessage(id) ? tDynamic(id) : value
}

export function term(category: TermCategory, value: string): string {
    if (value.includes('/')) {
        return value
            .split('/')
            .map(part => translatePart(category, part))
            .join('/')
    }
    return translatePart(category, value)
}

/**
 * A marker on a card : the sect, trait or path markers have a name in the catalog, any other is
 * text the player typed and shows as it is.
 */
export function markerLabel(marker: string): string {
    for (const category of ['sect', 'trait', 'path'] as const) {
        const id = termId(category, marker)
        if (hasMessage(id)) {
            return tDynamic(id)
        }
    }
    return marker
}
