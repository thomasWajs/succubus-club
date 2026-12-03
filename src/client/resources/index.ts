import { watch } from 'vue'
import {
    preloadAtlasTextures,
    preloadStaticTextures,
    preloadedAtlasTextures,
} from '@/client/resources/textures.ts'
import {
    applyCardLanguage,
    CardLanguageData,
    fetchCardLanguageData,
    hasCardLanguage,
    loadAllResourcesFiles,
} from '@/client/resources/cards.ts'
import { DEFAULT_UI_LANGUAGE, type UiLanguage } from '@/client/i18n/languages.ts'
import { uiLanguage } from '@/client/i18n/uiLanguage.ts'
import { useCoreStore } from '@/client/store/core.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { t } from '@/client/i18n/index.ts'
import * as logging from '@/client/logging.ts'

export async function fetchWithRetry(url: string, signal?: AbortSignal): Promise<Response> {
    const maxAttempts = 3
    let lastError: Error | undefined

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            const response = await fetch(url, { signal })
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`)
            }
            return response
        } catch (error) {
            // Nobody waits for this answer anymore
            if (signal?.aborted) {
                throw error
            }
            lastError = error as Error

            // Wait for 1 second before the next attempt
            if (attempt < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, 500))
            }
        }
    }

    throw new Error(`Failed to fetch ${url} after 3 attempts: ${lastError?.message}`)
}

/**
 * Cards of a language : their texts and their atlases. A player who changes language gets the new
 * ones, and the decoded atlases of the previous language are dropped (they weigh a lot).
 */

let languageLoad: Promise<void> = Promise.resolve()
let languageAbort: AbortController | undefined
let baseResourcesAreLoaded = false

async function loadCardLanguageData(
    language: UiLanguage,
    signal: AbortSignal,
): Promise<CardLanguageData | undefined> {
    if (!hasCardLanguage(language)) {
        return undefined
    }
    try {
        return await fetchCardLanguageData(language, signal)
    } catch (error) {
        if (!signal.aborted) {
            // The cards stay in English : better that than none
            logging.captureMessage(`Cards of ${language} failed to load : ${error}`, 'warning')
        }
        return undefined
    }
}

async function loadCardLanguageAtlases(language: UiLanguage, signal: AbortSignal) {
    try {
        await Promise.all(preloadAtlasTextures(language, signal))
        return language
    } catch (error) {
        if (signal.aborted) {
            return language
        }
        logging.captureMessage(`Atlases of ${language} failed to load : ${error}`, 'warning')
    }
    // The images of that language are lost, the English ones do the job
    await Promise.all(preloadAtlasTextures(DEFAULT_UI_LANGUAGE, signal))
    return DEFAULT_UI_LANGUAGE
}

async function loadCardLanguage(language: UiLanguage) {
    languageAbort?.abort()
    const abort = new AbortController()
    languageAbort = abort
    const core = useCoreStore()

    // A game in progress keeps playing : its cards change language at its next start
    if (baseResourcesAreLoaded && !core.gameIsStarted) {
        core.resourcesAreReady = false
    }
    // The next game must not use the atlases of the language we leave
    Object.keys(preloadedAtlasTextures).forEach(name => delete preloadedAtlasTextures[name])

    try {
        const [data, imagesLanguage] = await Promise.all([
            loadCardLanguageData(language, abort.signal),
            loadCardLanguageAtlases(language, abort.signal),
        ])
        if (abort.signal.aborted) {
            return
        }
        // Without its own atlases, the language has no images of its own
        const hasOwnImages = imagesLanguage === language
        applyCardLanguage(language, data && { ...data, images: hasOwnImages ? data.images : [] })
        if (baseResourcesAreLoaded) {
            core.resourcesAreReady = true
        }
    } catch (error) {
        if (!abort.signal.aborted) {
            throw error
        }
    }
}

/** Load the resources of the game, with the cards in the language given */
export async function loadAllResources(language: UiLanguage) {
    languageLoad = loadCardLanguage(language)
    await Promise.all([...loadAllResourcesFiles(), ...preloadStaticTextures(), languageLoad])
    baseResourcesAreLoaded = true

    // The player may have changed language since : wait for the last one
    let waited: Promise<void>
    do {
        waited = languageLoad
        await waited
    } while (waited !== languageLoad)
    useCoreStore().resourcesAreReady = true
}

/** Load the cards of the new language when the player changes the language of the interface */
export function followCardLanguage() {
    watch(uiLanguage, language => {
        languageLoad = loadCardLanguage(language).catch(error => {
            useBusStore().alertError(t('alerts.loadResources'))
            logging.captureException(error)
        })
    })
}
