import { useCoreStore } from '@/client/store/core.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { resetState, startGame } from '@/client/state/setup.ts'
import { translate, tWithError } from '@/client/i18n/index.ts'
import * as logging from '@/client/logging.ts'
import { waitUntil } from '@/shared/utils.ts'
import { GameType } from '@/shared/types/state.ts'
import { generateGameId } from '@/shared/state/ids.ts'
import { registerGameState } from '@/shared/registries.ts'
import { englishText } from '@/shared/i18n/english.ts'
import { type I18NMessage, I18NMessageError, msg } from '@/shared/i18n/message.ts'
import { ORDERED_PLAYER_COLORS } from '@/shared/const/game.ts'
import { BOT_NAME, BOT_PERM_ID } from '@/shared/const/bot.ts'
import { InvalidDeck } from '@/shared/types/errors.ts'
import { PlayerOid } from '@/shared/types/model.ts'
import { GameSpec, SpecError } from '@/client/engine/api.ts'
import {
    engineCatalog,
    EngineGone,
    EngineHost,
    EngineRefused,
    EngineTaken,
    savedEngineSeat,
} from '@/client/engine/host.ts'
import { cardDisplayName } from '@/client/engine/labels.ts'
import { Projection } from '@/client/engine/projection.ts'
import { runEngine } from '@/client/engine/driver.ts'

const ENGINE_NB_BOTS = 3
// A local zvtes-server without weights only offers scripted profiles ( its `GET /version` lists them )
const ENGINE_BOT_PROFILE = import.meta.env.VITE_ENGINE_BOT_PROFILE || 'network'

function botOf(seat: number, selfSeat: number): number {
    return seat < selfSeat ? seat + 1 : seat
}

const UNSUPPORTED_SHOWN = 8

// What the server is told of the user's seat : the player's name stays in the browser
const ANONYMOUS_NAME = 'human'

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
    const catalog = await engineCatalog()

    const nbSeats = ENGINE_NB_BOTS + 1
    const selfSeat = Math.floor(Math.random() * nbSeats)
    const spec: GameSpec = {
        time_limit: null,
        client: 'succubus-club',
        seats: Array.from({ length: nbSeats }, (_, seat) =>
            seat == selfSeat ?
                {
                    name: ANONYMOUS_NAME,
                    deck: selfCards,
                    player: {
                        type: 'human',
                        settings: {
                            views: 'steps',
                            text: true,
                            opportunities: false,
                        },
                    },
                }
            :   {
                    name: `${BOT_NAME}${botOf(seat, selfSeat)}`,
                    player: { type: 'bot', profile: ENGINE_BOT_PROFILE },
                },
        ),
    }

    let created: Awaited<ReturnType<typeof EngineHost.create>>
    try {
        created = await EngineHost.create(spec)
    } catch (e) {
        const refusal = e instanceof EngineRefused ? e.refusal : null
        const message =
            refusal && 'seat' in refusal && refusal.seat == selfSeat ?
                deckErrorMessage(refusal)
            :   null
        throw message ? new InvalidDeck(message, englishText(message)) : e
    }
    const names = spec.seats.map((seat, i) => {
        if (i == selfSeat) {
            return core.userProfile.playerName
        }
        const title = catalog.find(deck => deck.name == created.dealt[i])?.title
        return title ? `${seat.name} - ${title}` : seat.name
    })
    created.host.rememberNames(names)
    return setupTable(created.host, names, selfSeat)
}

async function rejoinEngineGame(): Promise<(() => void) | null> {
    const seat = savedEngineSeat()
    if (!seat) {
        return null
    }
    const { host, joined } = await EngineHost.resume(seat)
    if (joined.seat == null) {
        return null
    }
    // The names are lost with the tab's storage only : the server knows the user's seat as anonymous
    const names =
        seat.names ??
        joined.seats.map((s, i) =>
            i == joined.seat ? useCoreStore().userProfile.playerName : s.name,
        )
    return setupTable(host, names, joined.seat)
}

let resuming = false

// A game being taken back : starting another one waits
export function engineIsResuming(): boolean {
    return resuming
}

/**
 * Takes back the game a page reload interrupted, if there is one, once the resources are
 * loaded.
 */
export async function resumeEngineGame() {
    if (!savedEngineSeat()) {
        return
    }
    const core = useCoreStore()
    await waitUntil(() => core.resourcesAreReady, 500)
    if (core.gameIsStarted) {
        return
    }

    resuming = true
    try {
        const runEngine = await rejoinEngineGame()
        if (!runEngine) {
            return
        }
        startGame()
        runEngine()
    } catch (error) {
        if (error instanceof EngineGone || error instanceof EngineTaken) {
            useBusStore().alertWarning(translate(error.descriptor))
            return
        }
        useBusStore().alertError(tWithError('mainMenu.engineResumeError', error))
        logging.captureException(error)
    } finally {
        resuming = false
    }
}

function setupTable(host: EngineHost, names: string[], selfSeat: number): () => void {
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

    core.gameStateIsReady = true

    return () => {
        runEngine(host, projection)
    }
}
