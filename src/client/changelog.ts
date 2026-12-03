import { CURRENT_VERSION } from '@/shared/version.mjs'

export const latestChangelog = {
    version: CURRENT_VERSION,
    date: '2026-12-03',
    features: [
        'Internationalization ( cards and screens ) : french, spanish, portuguese',
        'Handle more "undo" situations',
    ],
    bugfixes: [
        'In Pupeeter mode : reinstate draw stacks, fix auto-replace',
        'Highlight reveal buttons in dark mode',
    ],
}
