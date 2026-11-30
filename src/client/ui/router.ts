import { createRouter, createWebHistory, START_LOCATION } from 'vue-router'
import MainMenu from '@/client/ui/screen/MainMenu.vue'
import Lobby from '@/client/ui/screen/Lobby.vue'
import GameRoom from '@/client/ui/screen/GameRoom.vue'
import JoinRoom from '@/client/ui/screen/JoinRoom.vue'
import Game from '@/client/ui/screen/Game.vue'
import PlayerAvailability from '@/client/ui/screen/PlayerAvailability.vue'
import { useCoreStore } from '@/client/store/core.ts'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import About from '@/client/ui/screen/about/About.vue'
import WhatIsThis from '@/client/ui/screen/about/WhatIsThis.vue'
import Requirements from '@/client/ui/screen/about/Requirements.vue'
import Contribute from '@/client/ui/screen/about/Contribute.vue'
import Copyright from '@/client/ui/screen/about/Copyright.vue'
import { joinLobby, leaveMultiplayer } from '@/client/multiplayer/lobby.ts'
import { isCrawler, isMobileDevice } from '@/client/game/display.ts'
import { leaveGameRoom } from '@/client/multiplayer/room.ts'
import { leaveGame } from '@/client/state/setup.ts'

export const ROUTES = {
    MainMenu: 'MainMenu',
    About: 'About',
    AboutWhatIsThis: 'AboutWhatIsThis',
    AboutRequirements: 'AboutRequirements',
    AboutContribute: 'AboutContribute',
    AboutCopyright: 'AboutCopyright',
    Lobby: 'Lobby',
    GameRoom: 'GameRoom',
    JoinRoom: 'JoinRoom',
    Game: 'Game',
    PlayerAvailability: 'PlayerAvailability',
} as const

const router = createRouter({
    history: createWebHistory(),
    scrollBehavior() {
        // always scroll to top
        return { top: 0 }
    },
    routes: [
        {
            path: '/',
            name: ROUTES.MainMenu,
            component: MainMenu,
        },
        {
            path: '/about',
            name: ROUTES.About,
            component: About,
            redirect: '/about/what-is-this',
            children: [
                {
                    path: 'what-is-this',
                    name: ROUTES.AboutWhatIsThis,
                    component: WhatIsThis,
                },
                {
                    path: 'requirements',
                    name: ROUTES.AboutRequirements,
                    component: Requirements,
                },
                {
                    path: 'contribute',
                    name: ROUTES.AboutContribute,
                    component: Contribute,
                },
                {
                    path: 'copyright',
                    name: ROUTES.AboutCopyright,
                    component: Copyright,
                },
            ],
        },

        {
            // Public : reachable standalone from a shared availability link, and
            // from the lobby / top bar. No lobby-joined guard.
            path: '/availability',
            name: ROUTES.PlayerAvailability,
            component: PlayerAvailability,
        },
        {
            path: '/lobby',
            name: ROUTES.Lobby,
            component: Lobby,
        },
        {
            path: '/lobby/room/:roomId',
            name: ROUTES.GameRoom,
            component: GameRoom,
        },
        {
            // Shareable join link. roomRef is a room name slug ( see roomSlug ) or a room id.
            path: '/join/:roomRef',
            name: ROUTES.JoinRoom,
            component: JoinRoom,
        },
        {
            path: '/game',
            name: ROUTES.Game,
            component: Game,
        },
    ],
})

router.beforeEach((to, from) => {
    const core = useCoreStore()
    const multiplayer = useMultiplayerStore()

    let leavingGame = false

    // If navigating outside the game, except back to the game room of a new table
    if (from.name == ROUTES.Game && !multiplayer.isReturningToRoom) {
        leavingGame = true

        if (core.gameIsStarted) {
            leaveGame()
        } else if (multiplayer.hasJoinedLobby) {
            leaveMultiplayer()
        }

        // the game is not started anymore
        core.gameIsStarted = false
    }

    // If leaving the game room ( but not to connect into the started game ),
    // drop out of the room. Covers the Leave button, the browser back button
    // and clicking away through the top bar.
    if (from.name == ROUTES.GameRoom && to.name != ROUTES.Game) {
        if (multiplayer.currentGameRoomId) {
            leaveGameRoom()
        }
    }

    // If trying to access the Game route and game is not started
    if (to.name == ROUTES.Game && !core.gameIsStarted) {
        // Redirect to MainMenu
        return { name: ROUTES.MainMenu }
    }

    // The multiplayer screens are desktop only : the main menu tells mobile users why
    const isMultiplayerRoute =
        to.name === ROUTES.Lobby || to.name === ROUTES.GameRoom || to.name === ROUTES.JoinRoom
    if (isMultiplayerRoute && isMobileDevice && !isCrawler()) {
        return { name: ROUTES.MainMenu }
    }

    if (to.name === ROUTES.Lobby) {
        // Out of a game, we've just left multiplayer
        if (leavingGame) {
            return { name: ROUTES.MainMenu }
        }
        // Reachable directly by URL : join the lobby on the way
        if (!multiplayer.hasJoinedLobby) {
            joinLobby()
        }
    }

    if (to.name === ROUTES.GameRoom) {
        // A fresh page load. A refresh rejoins in place ( see GameRoom.vue ), a pasted room
        // URL goes through the join screen.
        const roomId = String(to.params.roomId)
        if (from === START_LOCATION && multiplayer.currentGameRoomId !== roomId) {
            if (isPageReload()) {
                return
            }
            return { name: ROUTES.JoinRoom, params: { roomRef: roomId } }
        }

        // In the app, the game room needs both a joined lobby and a current room. Without
        // a room ( e.g. the back button after leaving it ) fall back to the lobby or main menu.
        if (!multiplayer.hasJoinedLobby || leavingGame) {
            return { name: ROUTES.MainMenu }
        }
        if (!multiplayer.currentGameRoomId) {
            return { name: ROUTES.Lobby }
        }
    }

    // Allow navigation
    return
})

// Is this page load a refresh, rather than a typed or pasted URL ?
function isPageReload(): boolean {
    const [navigation] = performance.getEntriesByType('navigation')
    return navigation instanceof PerformanceNavigationTiming && navigation.type === 'reload'
}

export default router
