import { computed, readonly, ref, watchEffect } from 'vue'
import { db } from '@/client/gateway/db.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'

/**
 * In-game UI theme : light or dark.
 *
 * Both themes share the same layout, fonts and controls; they only differ by their colors and
 * tabletop background. The dark theme is the default.
 *
 * The player picks dark, light or system ( follows the OS setting, live ). The choice is persisted
 * in the `settings` table ( like the tabletop background ). The resolved theme is exposed:
 *  - to scripts ( Phaser colours, HTML components ) through {@link isLightUi};
 *  - to stylesheets through the `data-ui-theme` attribute on the root element, which sets
 *    `color-scheme` ( see `_theme.scss` : `light-dark()` tokens, and the `dark-ui` mixin in
 *    `_mixins.scss` for what colors alone can't express ).
 */

export enum UiThemeChoice {
    Dark = 'dark',
    Light = 'light',
    System = 'system',
}

/** The theme choices, as offered to the player. */
export const UI_THEME_CHOICES: Array<{ value: UiThemeChoice; labelId: I18NMessageId }> = [
    { value: UiThemeChoice.Dark, labelId: 'preferences.theme.dark' },
    { value: UiThemeChoice.Light, labelId: 'preferences.theme.light' },
    { value: UiThemeChoice.System, labelId: 'preferences.theme.system' },
]

const SETTINGS_KEY = 'uiTheme'

const choice = ref<UiThemeChoice>(UiThemeChoice.Dark)

const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)')
const systemIsDark = ref(systemDarkQuery.matches)
systemDarkQuery.addEventListener('change', event => {
    systemIsDark.value = event.matches
})

/** Resolved theme */
export const isLightUi = computed(() =>
    choice.value === UiThemeChoice.System ?
        !systemIsDark.value
    :   choice.value === UiThemeChoice.Light,
)
/** Player's choice, which may be {@link UiThemeChoice.System} */
export const uiThemeChoice = readonly(choice)

watchEffect(() => {
    document.documentElement.dataset.uiTheme = isLightUi.value ? 'light' : 'dark'
})

function parseChoice(value: unknown): UiThemeChoice {
    return Object.values(UiThemeChoice).find(candidate => candidate === value) ?? UiThemeChoice.Dark
}

// Whether the player ever picked a theme ( otherwise the default applies )
let themeWasPicked = false

/** Whether the player ever picked a theme. Valid after {@link initUiTheme}. */
export function uiThemeWasPicked(): boolean {
    return themeWasPicked
}

/** Load the persisted theme. Call once at startup. */
export async function initUiTheme() {
    const stored = (await db.settings.get(SETTINGS_KEY))?.value
    themeWasPicked = stored !== undefined
    choice.value = parseChoice(stored)
}

export async function setUiThemeChoice(value: UiThemeChoice) {
    choice.value = value
    themeWasPicked = true
    await db.settings.put({ key: SETTINGS_KEY, value })
}
