export type TermCategory =
    | 'phase'
    | 'region'
    | 'cardType'
    | 'sect'
    | 'trait'
    | 'path'
    | 'discipline'
    | 'clan'
    | 'title'

/** Id, in the catalog, of the name of a game term : `terms.clan.brujah_antitribu` */
export function termId(category: TermCategory, value: string): string {
    const slug = value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
    return `terms.${category}.${slug}`
}
