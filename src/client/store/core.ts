import Phaser from 'phaser'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { Conductor } from '@/client/bot/conductor.ts'
import { DbDeck, DbUserProfile } from '@/client/gateway/db.ts'
import { shallowRef } from 'vue'
import { storeAvatar } from '@/client/gateway/user.ts'
import { initTabletopBackground } from '@/client/gateway/background.ts'
import { initUiTheme } from '@/client/gateway/uiTheme.ts'
import { initUiLanguage } from '@/client/i18n/uiLanguage.ts'
import { initThemePrompt } from '@/client/gateway/themePrompt.ts'

const userProfile = await DbUserProfile.get()

// The language comes first : whatever shows from here on is already in it, and it decides which
// card resources to fetch.
await initUiLanguage()

// The theme decides the default tabletop background, so load it first.
await initUiTheme()

// Load the custom tabletop background (if any) before the app renders, so both the
// loading screen and the game show it right away.
await initTabletopBackground()
// Needs both the theme and the background
await initThemePrompt()
let lastDeck = null as DbDeck | null
if (userProfile.lastDeckId) {
    lastDeck = await DbDeck.get(userProfile.lastDeckId)
}
// User has an avatar, but it's not stored to firebase. We ned to upload it.
if (userProfile.avatar && !userProfile.avatarFirebaseId) {
    storeAvatar(userProfile)
}

// Keep the Phaser.Game instance non-reactive by storing it here instead of the store.
// It helps with the performances.
const phaserGame = shallowRef<Phaser.Game | null>(null)

export function setPhaserGame(game: Phaser.Game | null) {
    phaserGame.value = game
}

export const useCoreStore = defineStore('core', {
    state: () => ({
        gameIsStarted: false,
        resourcesAreReady: false,
        phaserIsReady: false,
        gameStateIsReady: false,

        userProfile,
        selfDeck: lastDeck as DbDeck | null,

        conductor: null as Conductor | null,
    }),
    getters: {
        phaserGame(): Phaser.Game {
            if (!phaserGame.value) {
                throw new Error(
                    'Phaser game is not ready. Make sure to call setPhaserGame() before using it.',
                )
            }
            return phaserGame.value
        },
        gameIsReady(): boolean {
            return this.resourcesAreReady && this.phaserIsReady && this.gameStateIsReady
        },
    },
    actions: {},
})

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useCoreStore, import.meta.hot))
}
