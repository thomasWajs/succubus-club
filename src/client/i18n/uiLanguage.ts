import { readonly, ref, watch } from 'vue'
import { db } from '@/client/gateway/db.ts'
import { applyLanguage } from '@/client/i18n/index.ts'
import {
    DEFAULT_UI_LANGUAGE,
    detectUiLanguage,
    UI_LANGUAGES,
    type UiLanguage,
} from '@/client/i18n/languages.ts'

/**
 * Language of the interface.
 *
 * The player's choice is persisted in the `settings` table ( like the theme ). Until they pick
 * one, the language follows the browser's, so a later change of the browser language is followed.
 * The resolved language is exposed to scripts through {@link uiLanguage}, and to the document
 * through the `lang` attribute of the root element.
 */

const SETTINGS_KEY = 'uiLanguage'

const language = ref<UiLanguage>(DEFAULT_UI_LANGUAGE)

/** Resolved language of the interface */
export const uiLanguage = readonly(language)

watch(
    language,
    value => {
        document.documentElement.lang = value
    },
    { immediate: true },
)

// Whether the player ever picked a language ( otherwise the browser's applies )
let languageWasPicked = false

/** Whether the player ever picked a language. Valid after {@link initUiLanguage}. */
export function uiLanguageWasPicked(): boolean {
    return languageWasPicked
}

function parseChoice(value: unknown): UiLanguage | undefined {
    return UI_LANGUAGES.find(candidate => candidate.code === value)?.code
}

function show(value: UiLanguage) {
    applyLanguage(value)
    language.value = value
    announceTranslation(value)
}

/** Load the persisted language, or detect it. Call once at startup. */
export async function initUiLanguage() {
    const stored = parseChoice((await db.settings.get(SETTINGS_KEY))?.value)
    languageWasPicked = stored !== undefined
    show(stored ?? detectUiLanguage(navigator.languages))
}

export async function setUiLanguage(value: UiLanguage) {
    show(value)
    languageWasPicked = true
    await db.settings.put({ key: SETTINGS_KEY, value })
}

/**
 * Notice about a machine translated language. It is shown the first time the language is
 * displayed to the player, whether they picked it or it comes from their browser, and once per
 * language.
 */

const NOTICE_STORAGE_PREFIX = 'translation-notice-seen-'

const noticeLanguage = ref<UiLanguage>()

/** Language whose translation notice is waiting to be shown */
export const translationNoticeLanguage = readonly(noticeLanguage)

function announceTranslation(value: UiLanguage) {
    const info = UI_LANGUAGES.find(candidate => candidate.code === value)
    if (info?.machineTranslated && !localStorage.getItem(NOTICE_STORAGE_PREFIX + value)) {
        noticeLanguage.value = value
    }
}

export function dismissTranslationNotice() {
    if (noticeLanguage.value) {
        localStorage.setItem(NOTICE_STORAGE_PREFIX + noticeLanguage.value, 'true')
        noticeLanguage.value = undefined
    }
}
