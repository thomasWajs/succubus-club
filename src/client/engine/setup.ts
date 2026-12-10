import { useCoreStore } from '@/client/store/core.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { resetState } from '@/client/state/setup.ts'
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
import { EngineGone, EngineRefused } from '@/client/engine/host/errors.ts'
import { EngineHost } from '@/client/engine/host/host.ts'
import { savedEngineSeat } from '@/client/engine/host/seat.ts'
import { engineCatalog } from '@/client/engine/host/server.ts'
import { cardDisplayName } from '@/client/engine/labels.ts'
import { Projection } from '@/client/engine/projection/projection.ts'
import type { EnginePosition } from '@/client/engine/types.ts'
import { engineBegin, runEngine } from '@/client/engine/driver.ts'

const ENGINE_NB_BOTS = 3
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
    const catalog = await engineCatalog()

    const nbSeats = ENGINE_NB_BOTS + 1
    const selfSeat = Math.floor(Math.random() * nbSeats)
    const spec: GameSpec = {
        time_limit: null,
        client: 'succubus-club',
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
                            prompt_mode: 'smart',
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
            return seat.name
        }
        const title = catalog.find(deck => deck.name == created.dealt[i])?.title
        return title ? `${seat.name} - ${title}` : seat.name
    })
    created.host.rememberNames(names)
    return setupTable(created.host, names, selfSeat)
}

// Whether this tab holds a game the server still runs ( a page refreshed since )
export function engineGameInProgress(): boolean {
    return savedEngineSeat() != null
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
    // The titled names are lost with the tab's storage only : the server knows the names the spec sent
    const names = seat.names ?? joined.seats.map(s => s.name)
    return setupTable(host, names, joined.seat, seat.positions)
}

// The table set to where the game was joined ( engineBegin ). What plays it is run once the game
// screen shows : the steps a page refresh replays behind its loading screen, then the table shown
// ( see runEngine )
function setupTable(
    host: EngineHost,
    names: string[],
    selfSeat: number,
    positions?: EnginePosition[],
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
    engineBegin(host, projection, positions)

    return () => {
        runEngine()
    }
}
