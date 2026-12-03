import type { UiLanguage } from '@/client/i18n/languages.ts'

// The flags of the interface languages, named after the language code. Emoji flags are not an
// option : Chrome and Edge on Windows draw them as two letters ( "GB", "FR" ).
// Simplified drawings ( no coat of arms, no motto ), they are only shown a few pixels high. Unlike
// the icons, they keep their own colours, so they are used as images and not as masks.
const flagUrls = import.meta.glob<string>('@/client/resources/flags/*.svg', {
    query: '?url',
    import: 'default',
    eager: true,
})

export function flagUrl(language: UiLanguage): string {
    return Object.entries(flagUrls).find(([path]) => path.endsWith(`/${language}.svg`))?.[1] ?? ''
}
