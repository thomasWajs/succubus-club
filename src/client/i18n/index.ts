import type { App } from 'vue'
import { createI18n, type PluralizationRule } from 'vue-i18n'
import type en from '@/shared/i18n/locales/en.json'
import {
    type I18NMessage,
    I18NMessageError,
    type I18NMessageId,
    type I18NMessageParam,
    type I18NMessageParams,
} from '@/shared/i18n/message.ts'
import { DEFAULT_UI_LANGUAGE, UI_LANGUAGES, type UiLanguage } from '@/client/i18n/languages.ts'

/**
 * Translation of the interface.
 *
 * The rest of the code only uses {@link t} and {@link translate} : the library behind stays an
 * implementation detail. Reading them inside a computed, a template or a Phaser text prop is
 * reactive to the language.
 *
 * Messages are plain text : no markup in a catalog. A parameter named `count` selects the plural
 * form ( `one form | other forms`, or `none | one | other` ).
 */

// Every catalog has the shape of the English one ( checked by `npm run i18n:check` )
type I18NCatalog = typeof en

/**
 * Two forms follow the CLDR plural categories of the language ( so in French 0 is singular, as in
 * Portuguese ), three forms are `none | one | other`.
 */
function pluralRule(language: UiLanguage): PluralizationRule {
    const rules = new Intl.PluralRules(language)
    return (choice, choicesLength) => {
        if (choicesLength === 3) {
            return (
                choice === 0 ? 0
                : choice === 1 ? 1
                : 2
            )
        }
        return rules.select(choice) === 'one' ? 0 : 1
    }
}

// All the catalogs are bundled : they weigh about 60 KB each, and fetching one when the player
// changes language made the switch wait for the network
const catalogs = import.meta.glob<I18NCatalog>('@/shared/i18n/locales/*.json', {
    eager: true,
    import: 'default',
})

function catalogOf(language: UiLanguage): I18NCatalog {
    const path = Object.keys(catalogs).find(key => key.endsWith(`/${language}.json`))
    if (!path) {
        throw new Error(`No catalog for the language ${language}`)
    }
    return catalogs[path]
}

const i18n = createI18n({
    legacy: false,
    locale: DEFAULT_UI_LANGUAGE,
    // English is the reference catalog : a missing key reads in English, never as a raw id
    fallbackLocale: DEFAULT_UI_LANGUAGE,
    messages: Object.fromEntries(
        UI_LANGUAGES.map(language => [language.code, catalogOf(language.code)]),
    ),
    pluralRules: Object.fromEntries(
        UI_LANGUAGES.map(language => [language.code, pluralRule(language.code)]),
    ),
})

/**
 * Registers the library with the app. Only needed by `<I18nT>`, the component that puts markup
 * inside a message : `{name}` in the message is filled by the slot of that name, so a bold word
 * or a link stays in a template, never in a catalog.
 */
export function installI18n(app: App) {
    app.use(i18n)
}

/** Switch the language of the interface */
export function applyLanguage(language: UiLanguage) {
    i18n.global.locale.value = language
}

export function currentLanguage(): UiLanguage {
    return i18n.global.locale.value as UiLanguage
}

function resolveParam(param: I18NMessageParam): string | number {
    return typeof param === 'object' ? translate(param) : param
}

/** Text of a message id in the language of the interface */
export function t(id: I18NMessageId, params?: I18NMessageParams): string {
    if (!params) {
        return i18n.global.t(id)
    }
    const values: Record<string, string | number> = {}
    for (const [name, param] of Object.entries(params)) {
        values[name] = resolveParam(param)
    }
    const count = typeof params.count === 'number' ? params.count : undefined
    return count === undefined ? i18n.global.t(id, values) : i18n.global.t(id, values, count)
}

/** Whether the reference catalog holds an id : for the ids built from data, see `terms.ts` */
export function hasMessage(id: string): boolean {
    return i18n.global.te(id, DEFAULT_UI_LANGUAGE)
}

/** Text of an id built from data. The caller checked it with {@link hasMessage}. */
export function tDynamic(id: string): string {
    return i18n.global.t(id)
}

/**
 * Text of a message followed by what an exception says. The text of a {@link I18NMessageError} is
 * translated, any other exception says what the code threw.
 */
export function tWithError(id: I18NMessageId, error: unknown): string {
    const message = t(id)
    if (error instanceof I18NMessageError) {
        return t('common.errorWithDetail', { message, detail: translate(error.descriptor) })
    }
    return error instanceof Error ?
            t('common.errorWithDetail', { message, detail: error.message })
        :   message
}

/** Text of a message built elsewhere ( shared code, server ) */
export function translate(message: I18NMessage): string {
    return t(message.id, message.params)
}
