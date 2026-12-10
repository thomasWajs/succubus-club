/**
 * Checks the translation catalogs ( `src/shared/i18n/locales` ) against English, the reference :
 * a language offered to players must hold every id of English with the same parameters and the
 * same number of plural forms, no language may hold an id English does not know, and every id of
 * English must be used somewhere in the code. A language not offered yet is only reported.
 * Run it after any change to the texts :
 *
 *     npm run i18n:check
 *
 * Prints each problem, exits with 1 when there is one.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { UI_LANGUAGES } from '@/client/i18n/languages.ts'
import { termId } from '@/shared/i18n/termKey.ts'

const LOCALES_DIR = 'src/shared/i18n/locales'
const SOURCE_DIRS = ['src', 'script', 'api']
const SOURCE_EXTENSIONS = /\.(ts|vue|mjs)$/

type Catalog = Map<string, string>

function flatten(value: unknown, prefix: string, into: Catalog) {
    if (typeof value === 'string') {
        into.set(prefix, value)
    } else if (typeof value === 'object' && value !== null) {
        for (const [key, child] of Object.entries(value)) {
            flatten(child, prefix ? `${prefix}.${key}` : key, into)
        }
    }
}

function loadCatalog(code: string): Catalog {
    const catalog: Catalog = new Map()
    flatten(JSON.parse(readFileSync(join(LOCALES_DIR, `${code}.json`), 'utf8')), '', catalog)
    return catalog
}

/** Names of the parameters of a message. A literal such as `{'|'}` is not one. */
function paramNames(message: string): string[] {
    const withoutLiterals = message.replace(/\{'[^']*'\}/g, '')
    return [...withoutLiterals.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
}

function pluralForms(message: string): number {
    return message.replace(/\{'[^']*'\}/g, '').split('|').length
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
            return entry.name === 'node_modules' ? [] : sourceFiles(path)
        }
        return SOURCE_EXTENSIONS.test(entry.name) ? [path] : []
    })
}

const problems: string[] = []
const english = loadCatalog('en')

const present = new Set(
    readdirSync(LOCALES_DIR)
        .filter(file => file.endsWith('.json'))
        .map(file => file.replace(/\.json$/, '')),
)

for (const language of UI_LANGUAGES) {
    if (language.code === 'en') {
        continue
    }
    if (!present.has(language.code)) {
        problems.push(`${language.code} has no catalog`)
        continue
    }
    const catalog = loadCatalog(language.code)
    for (const [id, message] of english) {
        const translated = catalog.get(id)
        if (translated === undefined) {
            problems.push(`${language.code}: missing ${id}`)
            continue
        }
        if (paramNames(translated).join() !== paramNames(message).join()) {
            problems.push(
                `${language.code}: ${id} has the parameters {${paramNames(translated).join(', ')}} ` +
                    `instead of {${paramNames(message).join(', ')}}`,
            )
        }
        if (pluralForms(translated) !== pluralForms(message)) {
            problems.push(`${language.code}: ${id} has not the same number of plural forms`)
        }
    }
    for (const id of catalog.keys()) {
        if (!english.has(id)) {
            problems.push(`${language.code}: ${id} is not in English`)
        }
    }
}

// Every id of English must appear, quoted, in the code
const code = SOURCE_DIRS.flatMap(sourceFiles)
    .map(file => readFileSync(file, 'utf8'))
    .join('\n')
// The terms are looked up from data ( see src/client/i18n/terms.ts ), and so are the words of the
// bots' names ( see src/client/engine/botNames.ts ) : not found by their id
for (const id of english.keys()) {
    if (id.startsWith('terms.') || id.startsWith('botNames.')) {
        continue
    }
    if (!code.includes(`'${id}'`) && !code.includes(`"${id}"`)) {
        problems.push(`en: ${id} is not used`)
    }
}

// Every clan, title and card type of the card base must have a name in the catalog
const CARDBASE = 'public/assets/cardbase.json'
if (existsSync(CARDBASE)) {
    const cardbase = JSON.parse(readFileSync(CARDBASE, 'utf8')) as Record<
        string,
        { clan?: string; title?: string; type?: string }
    >
    const wanted = new Set<string>()
    for (const card of Object.values(cardbase)) {
        for (const clan of card.clan?.split('/') ?? []) {
            if (clan) {
                wanted.add(termId('clan', clan))
            }
        }
        if (card.title) {
            wanted.add(termId('title', card.title))
        }
        for (const type of card.type?.split('/') ?? []) {
            if (type) {
                wanted.add(termId('cardType', type))
            }
        }
    }
    for (const id of wanted) {
        if (!english.has(id)) {
            problems.push(`en: ${id} is used by the card base but not in the catalog`)
        }
    }
}

if (problems.length > 0) {
    process.stderr.write(`${problems.join('\n')}\n${problems.length} problem(s)\n`)
    process.exit(1)
}
process.stdout.write(`i18n ok : ${english.size} ids\n`)
