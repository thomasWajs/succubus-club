import { t } from '@/client/i18n/index.ts'

/**
 * The modifiers of the keyboard shortcuts.
 * Meta ( Cmd on Mac ) is left to the browser : it cannot be part of a shortcut.
 */
export type KeyModifiers = {
    ctrl?: boolean
    alt?: boolean
    shift?: boolean
}

// A key that types a letter, whatever the character obtained with the modifiers
// ( Option+T types a dagger on Mac )
function isLetterKeyCode(keyCode: number): boolean {
    return keyCode >= 65 && keyCode <= 90
}

export function getKeyModifiers(event: KeyboardEvent): KeyModifiers {
    // AltGr counts as Alt. On Windows it can come with a Ctrl that nobody pressed.
    const altGraph = event.getModifierState('AltGraph')

    // Shift may be needed just to type the character ( the plus sign on most keyboards,
    // the digits on AZERTY ) : it is a modifier only for letters and named keys ( Enter, F8... )
    const isLetter = isLetterKeyCode(event.keyCode) || /^\p{L}$/u.test(event.key)
    const isNamedKey = event.key.length > 1 && event.key != 'Dead'

    return {
        ctrl: event.ctrlKey && !altGraph,
        alt: event.altKey || altGraph,
        shift: event.shiftKey && (isLetter || isNamedKey),
    }
}

export function hasSameModifiers(a: KeyModifiers, b: KeyModifiers): boolean {
    return !!a.ctrl == !!b.ctrl && !!a.alt == !!b.alt && !!a.shift == !!b.shift
}

/** The name of the pressed key, without its modifiers */
export function getKeyName(event: KeyboardEvent): string {
    if (event.key == ' ') {
        return 'SPACE'
    }
    // Alt may have changed the character
    if (getKeyModifiers(event).alt && isLetterKeyCode(event.keyCode)) {
        return String.fromCharCode(event.keyCode)
    }
    return event.key.toUpperCase()
}

/** The text of a whole shortcut, in the language of the interface */
export function shortcutText(keyName: string, modifiers: KeyModifiers = {}): string {
    return [
        modifiers.ctrl ? t('manual.keys.ctrl') : '',
        modifiers.alt ? t('manual.keys.alt') : '',
        modifiers.shift ? t('cameraControls.shift') : '',
        keyName,
    ]
        .filter(part => part)
        .join(' ')
}

/** Copy, cut, paste and select all must keep working on the page */
export function isTextEditingShortcut(event: KeyboardEvent): boolean {
    return (
        hasSameModifiers(getKeyModifiers(event), { ctrl: true }) &&
        ['A', 'C', 'V', 'X'].includes(String.fromCharCode(event.keyCode))
    )
}
