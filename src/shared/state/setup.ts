import { Player } from '@/shared/model/Player.ts'
import { DeckList } from '@/shared/types/gateway.ts'
import {
    CardRegionVisibility,
    INITIAL_HAND_SIZE,
    INITIAL_UNCONTROLLED_SIZE,
    RegionName,
} from '@/shared/const/model.ts'
import {
    GRID_SIZE,
    ORDERED_PLAYER_COLORS,
    TORPOR_ZONE_Y,
    VERTICAL_SEPARATOR_DEFAULT_X,
} from '@/shared/const/game.ts'
import { registerGameState } from '@/shared/registries.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { User, UserDecks } from '@/shared/types/multiplayer.ts'
import { generateCardRegionOid, generateGameId } from '@/shared/state/ids.ts'
import { isCryptId } from '@/shared/model/Card.ts'
import { InvalidDeck } from '@/shared/types/errors.ts'
import { msg } from '@/shared/i18n/message.ts'
import { GameType } from '@/shared/types/state.ts'
import { CardRegion } from '@/shared/model/CardRegion.ts'
import {
    computePerimeterLayout,
    freeTableCryptSlotPosition,
    PLAY_AREA_CENTER,
} from '@/shared/state/freeTableLayout.ts'

function loadDeck(gameState: GameState, player: Player, deckList: DeckList) {
    for (const [krcgId, quantity] of Object.entries(deckList)) {
        if (isCryptId(krcgId)) {
            for (let i = 0; i < quantity; i++) {
                gameState.createCryptCard(krcgId, player, player.crypt)
            }
        } else {
            for (let i = 0; i < quantity; i++) {
                gameState.createLibraryCard(krcgId, player, player.library)
            }
        }
    }
}

export function setupPlayArea(gameState: GameState, player: Player, deckList: DeckList) {
    loadDeck(gameState, player, deckList)

    if (player.library.length < INITIAL_HAND_SIZE) {
        throw new InvalidDeck(
            msg('deck.errors.libraryTooSmall', { count: INITIAL_HAND_SIZE }),
            `Library must contains at least ${INITIAL_HAND_SIZE} cards`,
        )
    }
    if (player.crypt.length < INITIAL_UNCONTROLLED_SIZE) {
        throw new InvalidDeck(
            msg('deck.errors.cryptTooSmall', { count: INITIAL_UNCONTROLLED_SIZE }),
            `Crypt must contains at least ${INITIAL_UNCONTROLLED_SIZE} cards`,
        )
    }

    player.crypt.shuffle()
    player.library.shuffle()

    // Draw 7 library cards
    for (let i = 0; i < INITIAL_HAND_SIZE; i++) {
        const card = player.library.firstCard
        gameState.moveCardToRegion(card, player.hand, i)
    }

    // Draw 4 crypt cards
    if (gameState.isFreeTable && gameState.table) {
        // Free Table : face-down, on the shared table ( see
        // freeTableCryptSlotPosition ) rather than player.uncontrolled, which
        // isn't displayed in Free Table mode.
        const table = gameState.table
        for (let i = 0; i < INITIAL_UNCONTROLLED_SIZE; i++) {
            const card = player.crypt.firstCard
            gameState.moveCardToRegion(card, table)
            const position = freeTableCryptSlotPosition(player, i)
            card.setCoordinates(position.x, position.y)
            card.isFlipped = true
        }
    } else {
        for (let i = 0; i < INITIAL_UNCONTROLLED_SIZE; i++) {
            const card = player.crypt.firstCard
            card.x = VERTICAL_SEPARATOR_DEFAULT_X + 8 * GRID_SIZE * i
            card.y = TORPOR_ZONE_Y
            gameState.moveCardToRegion(card, player.uncontrolled)
        }
    }
}

export function setupMultiplayerGameState(
    gameState: GameState,
    seatedUsers: (User | undefined)[],
    userDecks: UserDecks,
) {
    gameState.gameId = generateGameId()
    gameState.gameType = GameType.Multiplayer
    registerGameState(gameState.gameId, gameState)

    if (gameState.isFreeTable) {
        gameState.table = new CardRegion(
            gameState.gameId,
            generateCardRegionOid(),
            RegionName.Table,
            CardRegionVisibility.VisibleToAll,
        )
        gameState.theEdgeWidgetPosition = { ...PLAY_AREA_CENTER }
    }

    for (let i = 0; i < seatedUsers.length; i++) {
        const user = seatedUsers[i]
        if (!user) {
            throw new Error(`User ${i} is undefined`)
        }

        const deckList = userDecks[user?.permId]
        if (!deckList) {
            throw new Error(`User ${user.name} has no deck list`)
        }

        const player = gameState.createPlayer(user.name, ORDERED_PLAYER_COLORS[i], user.permId)

        if (gameState.isFreeTable) {
            const { position, rotation } = computePerimeterLayout(seatedUsers.length, i)
            player.widgetPosition = position
            player.widgetRotation = rotation
        }

        gameState.usersToPlayer[user.permId] = player.oid
        setupPlayArea(gameState, player, deckList)
    }
}
