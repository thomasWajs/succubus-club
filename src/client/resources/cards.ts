import { shallowRef } from 'vue'
import { fetchWithRetry } from '@/client/resources/index.ts'
import { gameResources, registerCardTranslator, setGameResources } from '@/shared/registries.ts'
import { DEFAULT_UI_LANGUAGE, type UiLanguage } from '@/client/i18n/languages.ts'
import { KrcgId } from '@/shared/types/gateway.ts'
import { CardTranslation } from '@/shared/types/resources.ts'

/**
 * Resource loading
 */

// What the build found for the languages with their own card resources, with the hashes of their
// files for cache busting (see LOCALIZED_RESOURCES in the vite config)
type LocalizedResources = Record<string, { texts: string; atlases: Record<string, string> }>
declare const ATLAS_HASHES: Record<string, { texture: string; json: string }>
declare const LOCALIZED_RESOURCES: LocalizedResources

const BASE_URL = import.meta.env.BASE_URL
export const ASSETS_URL = `${BASE_URL}assets`
export const ATLAS_PATH = `${ASSETS_URL}/atlas`

// Folder of the card images of each language, in `public/assets/cards`
const CARD_IMAGE_FOLDERS: Record<UiLanguage, string> = {
    en: 'en-EN',
    fr: 'fr-FR',
    es: 'es-ES',
    'pt-BR': 'pt-BR',
}
const DEFAULT_CARD_IMAGE_FOLDER = CARD_IMAGE_FOLDERS[DEFAULT_UI_LANGUAGE]

// Derived from the atlases discovered at build time (see ATLAS_HASHES in the vite
// config), so a dynamic number of recent_N atlases is picked up automatically.
export type AtlasName = string
export const ATLASES: AtlasName[] = Object.keys(ATLAS_HASHES)

// The English atlases. Add hash for Cache-busting
export const atlasUrls = Object.fromEntries(
    ATLASES.map(name => [
        name,
        {
            texture: `${ATLAS_PATH}/${name}.avif?v=${ATLAS_HASHES[name].texture}`,
            json: `${ATLAS_PATH}/${name}.json?v=${ATLAS_HASHES[name].json}`,
        },
    ]),
) as Record<AtlasName, { texture: string; json: string }>

/**
 * Cards in another language than English
 *
 * A language has the name and text of the cards VDB translated, and the images it drew. The other
 * cards stay in English, text and image. The game logic never reads these texts.
 */

// What a language says of its cards : its translations, and the images it has of its own
export interface CardLanguageData {
    texts: Record<KrcgId, CardTranslation>
    images: string[]
}

const translations = shallowRef<Record<KrcgId, CardTranslation>>({})
const localImages = shallowRef<{ folder: string; names: ReadonlySet<string> }>({
    folder: DEFAULT_CARD_IMAGE_FOLDER,
    names: new Set(),
})

// Read in a computed or a template, the translation is reactive to a change of language
registerCardTranslator(krcgId => translations.value[krcgId])

/** Whether the build has card resources for this language : otherwise its cards stay English */
export function hasCardLanguage(language: UiLanguage): boolean {
    return language in LOCALIZED_RESOURCES
}

/** Texture of an atlas in a language. The frames are the same in every language. */
export function atlasTextureUrl(name: AtlasName, language: UiLanguage): string {
    const hash = LOCALIZED_RESOURCES[language]?.atlases[name]
    return hash ? `${ATLAS_PATH}/${language}/${name}.avif?v=${hash}` : atlasUrls[name].texture
}

/** Image of a card outside the atlases : in the language when it has one, else in English */
export function cardImageUrl(imageName: string): string {
    const { folder, names } = localImages.value
    return `${ASSETS_URL}/cards/${names.has(imageName) ? folder : DEFAULT_CARD_IMAGE_FOLDER}/${imageName}.avif`
}

/** Fetch what a language says of its cards */
export async function fetchCardLanguageData(
    language: UiLanguage,
    signal: AbortSignal,
): Promise<CardLanguageData> {
    const hash = LOCALIZED_RESOURCES[language]?.texts
    const response = await fetchWithRetry(
        `${ASSETS_URL}/cardbase.${language}.json?v=${hash}`,
        signal,
    )
    return await response.json()
}

/** Show the cards in a language : without data, they are in English */
export function applyCardLanguage(language: UiLanguage, data?: CardLanguageData) {
    translations.value = data?.texts ?? {}
    localImages.value = {
        folder: CARD_IMAGE_FOLDERS[language],
        names: new Set(data?.images ?? []),
    }
}

async function loadOneResourceFile(url: string, destination: keyof typeof gameResources) {
    const response = await fetchWithRetry(url)
    setGameResources(destination, await response.json())
}

async function loadAtlasJson(name: AtlasName, url: string) {
    const response = await fetchWithRetry(url)
    gameResources.atlasJsons[name] = await response.json()
}

export function loadAllResourcesFiles() {
    return [
        loadOneResourceFile(`${ASSETS_URL}/cardbase.json`, 'cardbase'),
        loadOneResourceFile(`${ASSETS_URL}/preconDecks.json`, 'preconDecks'),
        loadOneResourceFile(`${ASSETS_URL}/setsAndPrecons.json`, 'setsAndPrecons'),
        ...ATLASES.map(name => loadAtlasJson(name, atlasUrls[name].json)),
    ]
}
