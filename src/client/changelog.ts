import { CURRENT_VERSION } from '@/shared/version.mjs'

export const latestChangelog = {
    version: CURRENT_VERSION,
    date: '2026-12-31',
    features: [
        'Handle modifiers on shortcuts ( ctrl alt shift )',
        'New user preference to use shortcuts on hover instead of buttons',
        'Change GameRoom config from within the room',
    ],
    bugfixes: [
        'Fix incorrect french cards',
        'Handle picked seating in SCS',
        'Show the correct count of votes casted in the logs',
    ],
}
