import { useCoreStore } from '@/client/store/core.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineSettingsStore } from '@/client/store/engineSettings.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { leaveGame, resetState, startGame } from '@/client/state/setup.ts'
import router, { ROUTES } from '@/client/ui/router.ts'
import * as logging from '@/client/logging.ts'
import { translate, tWithError } from '@/client/i18n/index.ts'
import { waitUntil } from '@/shared/utils.ts'
import { GameType } from '@/shared/types/state.ts'
import { generateGameId } from '@/shared/state/ids.ts'
import { registerGameState } from '@/shared/registries.ts'
import { englishText } from '@/shared/i18n/english.ts'
import { type I18NMessage, I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { ORDERED_PLAYER_COLORS } from '@/shared/const/game.ts'
import { BOT_PERM_ID } from '@/shared/const/bot.ts'
import { InvalidDeck } from '@/shared/types/errors.ts'
import { PlayerOid } from '@/shared/types/model.ts'
import { GameSpec, SpecError } from '@/client/engine/api.ts'
import { EngineGone, EngineRefused, EngineTaken } from '@/client/engine/host/errors.ts'
import { EngineHost } from '@/client/engine/host/host.ts'
import { promptingSettings } from '@/client/engine/prompting.ts'
import { gameGone } from '@/client/engine/host/link.ts'
import { forgetSeat, savedEngineSeat, savedLayout } from '@/client/engine/host/seat.ts'
import { botNames } from '@/client/engine/botNames.ts'
import { cardDisplayName } from '@/client/engine/labels.ts'
import { Projection } from '@/client/engine/projection/projection.ts'
import type { EngineLayout } from '@/client/engine/types.ts'
import { engineBegin, runEngine } from '@/client/engine/driver.ts'

const ENGINE_NB_BOTS = 4
// A local zvtes-server without weights only offers scripted profiles ( its `GET /version` lists them )
const ENGINE_BOT_PROFILE = import.meta.env.VITE_ENGINE_BOT_PROFILE || 'network'

function botOf(seat: number, selfSeat: number): number {
    return seat < selfSeat ? seat + 1 : seat
}

const UNSUPPORTED_SHOWN = 8

function deckErrorMessage(error: SpecError): I18NMessage | null {
    switch (error.error) {
        case 'deck_size':
            return msg('deck.errors.engineDeckSize', {
                crypt: error.crypt,
                library: error.library,
            })
        case 'unknown_card':
            return msg('deck.errors.engineUnknownCard', { card: cardDisplayName(error.id) })
        case 'unsupported': {
            const names = error.cards.map(cardDisplayName)
            const cards = names.slice(0, UNSUPPORTED_SHOWN).join(', ')
            return names.length > UNSUPPORTED_SHOWN ?
                    msg('deck.errors.engineUnsupportedMore', {
                        count: names.length,
                        cards,
                        more: names.length - UNSUPPORTED_SHOWN,
                    })
                :   msg('deck.errors.engineUnsupported', { count: names.length, cards })
        }
        default:
            return null
    }
}

export async function setupEngineGame(): Promise<() => void> {
    const core = useCoreStore()

    if (!core.selfDeck) {
        throw new I18NMessageError(msg('mainMenu.deckRequired'), 'No deck list')
    }

    const selfCards = core.selfDeck.cards
    // Told to the engine below : the windows passed in at the last game are off
    useEngineSettingsStore().startGame()

    const nbSeats = ENGINE_NB_BOTS + 1
    const selfSeat = Math.floor(Math.random() * nbSeats)
    const names = botNames(ENGINE_NB_BOTS)
    const spec: GameSpec = {
        time_limit: null,
        client: 'succubus-club',
        // The bots play decks of the recent winners
        bot_pool: 'meta',
        seats: Array.from({ length: nbSeats }, (_, seat) =>
            seat == selfSeat ?
                {
                    // The engine's texts name the seat so ( the server does not record it )
                    name: core.userProfile.playerName,
                    deck: selfCards,
                    player: {
                        type: 'human',
                        settings: {
                            views: 'steps',
                            text: true,
                            ...promptingSettings(useEngineSettingsStore().prompting),
                        },
                    },
                }
            :   {
                    name: names[botOf(seat, selfSeat) - 1],
                    player: { type: 'bot', profile: ENGINE_BOT_PROFILE },
                },
        ),
    }

    let host: EngineHost
    try {
        host = await EngineHost.create(spec)
    } catch (e) {
        const refusal = e instanceof EngineRefused ? e.refusal : null
        const message =
            refusal && 'seat' in refusal && refusal.seat == selfSeat ?
                deckErrorMessage(refusal)
            :   null
        throw message ? new InvalidDeck(message, englishText(message)) : e
    }
    return setupTable(
        host,
        spec.seats.map(seat => seat.name),
        selfSeat,
    )
}

// Whether the browser holds a seat kept ( a page refreshed or a browser closed since ) : a game
// the server may have ended meanwhile, see engineGameStillRuns
export function engineGameInProgress(): boolean {
    return savedEngineSeat() != null
}

// Whether the seat kept is of a game the server still runs : forgotten when it ended ( its idle
// time passed, a restart ). Held while the server is out of reach
export async function engineGameStillRuns(): Promise<boolean> {
    const seat = savedEngineSeat()
    if (!seat) {
        return false
    }
    if (await gameGone(seat.game)) {
        forgetSeat(seat.game)
        return false
    }
    return true
}

// The game in progress given up : ended on the server
export async function abandonEngineGame() {
    const seat = savedEngineSeat()
    if (seat) {
        await EngineHost.abandon(seat)
    }
}

/**
 * Takes back the game a page refresh interrupted, once the resources are loaded. Throws when the
 * game is gone or played in another tab.
 */
export async function resumeEngineGame(): Promise<() => void> {
    const seat = savedEngineSeat()
    if (!seat) {
        throw new EngineGone()
    }
    await waitUntil(() => useCoreStore().resourcesAreReady, 500)
    // Told again from its start : the table and its log rebuilt as the game went
    const { host, joined } = await EngineHost.resume(seat, true)
    if (joined.seat == null) {
        host.close()
        throw new EngineGone()
    }
    // The windows passed in are those the engine holds, not the ones of the last game played
    useEngineSettingsStore().startGame(host.joinedPrompting)
    // The server knows the names the spec sent
    return setupTable(
        host,
        joined.seats.map(s => s.name),
        joined.seat,
        savedLayout(seat),
    )
}

// The game kept, joined again and shown, as after a page refresh : told to the user when it can't
export async function resumeSavedEngineGame() {
    try {
        const run = await resumeEngineGame()
        startGame()
        run()
    } catch (error) {
        if (error instanceof EngineGone || error instanceof EngineTaken) {
            useBusStore().alertWarning(translate(error.descriptor))
            return
        }
        useBusStore().alertError(tWithError('mainMenu.engineResumeError', error))
        logging.captureException(error)
    }
}

// The game the server paused for its idle time, taken back : the game screen is left first, so the
// game is joined again and shown from the menu as a refreshed page's is
export async function resumePausedEngineGame() {
    await leaveGame()
    await router.push({ name: ROUTES.MainMenu })
    await resumeSavedEngineGame()
}

// The table set to where the game was joined ( engineBegin ). What plays it is run once the game
// screen shows : the steps a page refresh replays behind its loading screen, then the table shown
// ( see runEngine )
function setupTable(
    host: EngineHost,
    names: string[],
    selfSeat: number,
    layout?: EngineLayout | null,
): () => void {
    const core = useCoreStore()
    const gameState = useGameStateStore()

    resetState()

    // noinspection JSConstantReassignment
    gameState.gameId = generateGameId()
    gameState.gameType = GameType.Engine
    registerGameState(gameState.gameId, gameState)

    const playersOid: PlayerOid[] = names.map((name, i) => {
        if (i == selfSeat) {
            const selfPlayer = gameState.createPlayer(
                name,
                ORDERED_PLAYER_COLORS[0],
                core.userProfile.permanentId,
            )
            gameState.usersToPlayer[core.userProfile.permanentId] = selfPlayer.oid
            return selfPlayer.oid
        }
        const bot = botOf(i, selfSeat)
        return gameState.createPlayer(name, ORDERED_PLAYER_COLORS[bot], `${BOT_PERM_ID}${bot}`).oid
    })
    const projection = new Projection(gameState, playersOid)
    engineBegin(host, projection, layout)

    return () => {
        runEngine()
    }
}
