import en from '@/shared/i18n/locales/en.json'
import type { I18NMessage, I18NMessageParam } from '@/shared/i18n/message.ts'

/**
 * The English text of a message. Shared code and the server use it for what stays in English
 * ( logs, errors sent to Sentry, bot decisions ) : the players read the translation, made by the
 * client. The browser build compiles the catalogs into functions, so this only reads real text on
 * the server and in scripts : in the browser, never decide anything from it.
 */

function find(id: string): string | undefined {
    let node: unknown = en
    for (const key of id.split('.')) {
        node =
            typeof node === 'object' && node !== null ?
                (node as Record<string, unknown>)[key]
            :   undefined
    }
    return typeof node === 'string' ? node : undefined
}

function lookup(id: string): string {
    return find(id) ?? id
}

function paramText(param: I18NMessageParam): string {
    return typeof param === 'object' ? englishText(param) : String(param)
}

export function englishText(message: I18NMessage): string {
    const params = message.params ?? {}
    let text = lookup(message.id)

    // A numeric count picks the plural form : `one | other`, or `none | one | other`
    const count = params.count
    const forms = text.replace(/\{'[^']*'\}/g, match => match.replace('|', '\u0000')).split('|')
    if (typeof count === 'number' && forms.length > 1) {
        const index =
            forms.length === 3 ?
                count === 0 ? 0
                : count === 1 ? 1
                : 2
            : count === 1 ? 0
            : 1
        text = forms[index]
    } else {
        text = forms[0]
    }
    text = text.trim().replace('\u0000', '|')

    return text
        .replace(/\{'([^']*)'\}/g, '$1')
        .replace(/\{(\w+)\}/g, (whole, name: string) =>
            name in params ? paramText(params[name]) : whole,
        )
}
