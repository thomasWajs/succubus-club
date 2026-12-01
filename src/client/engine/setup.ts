import { useCoreStore } from '@/client/store/core.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { resetState } from '@/client/state/setup.ts'
import { GameType } from '@/shared/types/state.ts'
import { generateGameId } from '@/shared/state/ids.ts'
import { gameResources, registerGameState } from '@/shared/registries.ts'
import { ORDERED_PLAYER_COLORS } from '@/shared/const/game.ts'
import { BOT_NAME, BOT_PERM_ID } from '@/shared/const/bot.ts'
import { InvalidDeck } from '@/shared/types/errors.ts'
import { PlayerOid } from '@/shared/types/model.ts'
import { GameSpec, SpecError } from '@/client/engine/api.ts'
import { EngineHost, engineCatalog, EngineRefused, savedEngineSeat } from '@/client/engine/host.ts'
import { Projection } from '@/client/engine/projection.ts'
import { runEngine } from '@/client/engine/driver.ts'

const ENGINE_NB_BOTS = 3
const ENGINE_BOT_PROFILE = 'network'

function botOf(seat: number, selfSeat: number): number {
    return seat < selfSeat ? seat + 1 : seat
}

function deckErrorMessage(error: SpecError): string | null {
    switch (error.error) {
        case 'deck_size':
            return `The deck is too small ( ${error.crypt} crypt cards, ${error.library} library cards )`
        case 'unknown_card':
            return `The rules engine doesn't know the card ${error.id}`
        case 'unsupported': {
            const names = error.cards.map(id => gameResources.cardbase[id]?.name ?? id)
            const shown = names.slice(0, 8).join(', ')
            const more = names.length > 8 ? ` and ${names.length - 8} more` : ''
            return `The rules engine doesn't know ${names.length} card(s) of this deck : ${shown}${more}`
        }
        default:
            return null
    }
}

export async function setupEngineGame(): Promise<() => void> {
    const core = useCoreStore()

    if (!core.selfDeck) {
        throw new Error(`No deck list`)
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
                    name: core.userProfile.playerName,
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
        throw message ? new InvalidDeck(message) : e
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

export async function resumeEngineGame(): Promise<(() => void) | null> {
    const seat = savedEngineSeat()
    if (!seat) {
        return null
    }
    const { host, joined } = await EngineHost.resume(seat)
    if (joined.seat == null) {
        return null
    }
    return setupTable(host, seat.names ?? joined.seats.map(seat => seat.name), joined.seat)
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
