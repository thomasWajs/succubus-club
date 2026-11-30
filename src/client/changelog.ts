import { CURRENT_VERSION } from '@/shared/version.mjs'

export const latestChangelog = {
    version: CURRENT_VERSION,
    date: '2026-11-30',
    features: [
        'Complete rework of the right column',
        'Enhanced logs',
        'Rulings : show linked cards',
        'Button to bring into play an uncontrolled full vampire',
        'Button to retro-influence',
        'Key mapping for +/- pool',
        'Shareable url to direct join into a game room',
        'Experimental feature : "Auto-replace card" ( enable in user preferences )',
    ],
    bugfixes: [
        'Display the change pool dialog under the pool diamond',
        'Fix "SCS Error: Connection is already in another room"',
    ],
}
