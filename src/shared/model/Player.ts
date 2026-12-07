import { BaseModel } from '@/shared/model/BaseModel.ts'
import { CardRegion } from '@/shared/model/CardRegion.ts'
import {
    CardRegionVisibility,
    PLAYER_NAME_LEGIBLE_LENGTH,
    RegionName,
    VICTORY_POINT,
} from '@/shared/const/model.ts'
import { CryptCard, LibraryCard, Minion, Vampire } from '@/shared/model/Card.ts'
import { PermanentId } from '@/shared/types/multiplayer.ts'
import {
    DEFAULT_PLAYER_SCALE,
    HORIZONTAL_SEPARATOR_DEFAULT_Y,
    VERTICAL_SEPARATOR_DEFAULT_X,
} from '@/shared/const/game.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { generateCardRegionOid } from '@/shared/state/ids.ts'
import { BOT_PERM_ID } from '@/shared/const/bot.ts'
import {
    AnyCardRegion,
    GameId,
    PlayerCardRegions,
    PlayerOid,
    Point2D,
    Separators,
} from '@/shared/types/model.ts'

// What a pool change did to the player's standing : out of the game or back in, and the VP their
// predator got ( or gave back : negative )
export interface Standing {
    isOusted: boolean
    predator: Player | null
    victoryPoints: number
}

function oustVictoryPoints(gameState: GameState): number {
    return gameState.competingPlayers.length == 2 ? 2 * VICTORY_POINT : VICTORY_POINT
}

export class Player extends BaseModel {
    shortName: string

    constructor(
        public gameId: GameId,
        public oid: PlayerOid,
        public permId: PermanentId,
        public cardRegions: PlayerCardRegions,
        public name: string,
        public rgbaColor: string,
        public pool: number,
        public victoryPoints = 0,
        public isOusted = false,
        public scale = DEFAULT_PLAYER_SCALE,
        public separators: Separators = {
            verticalX: VERTICAL_SEPARATOR_DEFAULT_X,
            horizontalY: HORIZONTAL_SEPARATOR_DEFAULT_Y,
        },
        // Anchor position of this player's PlayerWidget on the shared table, in Free Table mode.
        public widgetPosition: Point2D = { x: 0, y: 0 },
        // Facing rotation of this player's PlayerWidget ( and their cards on the shared
        // table ), toward the table center. In Free Table mode only, see freeTableLayout.ts.
        public widgetRotation = 0,
        // Not currently in use
        // public handSize = INITIAL_HAND_SIZE,
    ) {
        super(gameId, oid)
        if (name.length <= PLAYER_NAME_LEGIBLE_LENGTH) {
            this.shortName = this.name
        } else {
            this.shortName = `${this.name.substring(0, PLAYER_NAME_LEGIBLE_LENGTH - 2)}...`
        }
    }

    static createCardRegions(gameState: GameState): PlayerCardRegions {
        const gameId = gameState.gameId
        return {
            library: new CardRegion<LibraryCard>(
                gameId,
                generateCardRegionOid(),
                RegionName.Library,
                CardRegionVisibility.Hidden,
            ),
            crypt: new CardRegion<CryptCard>(
                gameId,
                generateCardRegionOid(),
                RegionName.Crypt,
                CardRegionVisibility.Hidden,
            ),
            ashHeap: new CardRegion(
                gameId,
                generateCardRegionOid(),
                RegionName.AshHeap,
                CardRegionVisibility.VisibleToAll,
            ),
            removed: new CardRegion(
                gameId,
                generateCardRegionOid(),
                RegionName.Removed,
                CardRegionVisibility.VisibleToAll,
            ),
            hand: new CardRegion<LibraryCard>(
                gameId,
                generateCardRegionOid(),
                RegionName.Hand,
                CardRegionVisibility.VisibleToController,
            ),
            uncontrolled: new CardRegion(
                gameId,
                generateCardRegionOid(),
                RegionName.Uncontrolled,
                CardRegionVisibility.VisibleToController,
            ),
            torpor: new CardRegion(
                gameId,
                generateCardRegionOid(),
                RegionName.Torpor,
                CardRegionVisibility.VisibleToAll,
            ),
            ready: new CardRegion(
                gameId,
                generateCardRegionOid(),
                RegionName.Ready,
                CardRegionVisibility.VisibleToAll,
            ),
        }
    }

    get isBot() {
        return this.permId.startsWith(BOT_PERM_ID)
    }

    /**
     * Shorthands to save some typing in other parts of the codebase
     */
    get library() {
        return this.cardRegions.library
    }

    get crypt() {
        return this.cardRegions.crypt
    }

    get ashHeap() {
        return this.cardRegions.ashHeap
    }

    get removed() {
        return this.cardRegions.removed
    }

    get hand() {
        return this.cardRegions.hand
    }

    get uncontrolled() {
        return this.cardRegions.uncontrolled
    }

    get torpor() {
        return this.cardRegions.torpor
    }

    get ready() {
        return this.cardRegions.ready
    }

    get allCardRegions(): AnyCardRegion[] {
        return Object.values(this.cardRegions)
    }

    get prey(): Player | undefined {
        const gameState = this.gameState
        if (gameState.competingPlayers.length <= 1) {
            return undefined
        }
        return gameState.competingPlayers[
            (gameState.competingPlayers.indexOf(this) + 1) % gameState.competingPlayers.length
        ]
    }

    get predator(): Player | undefined {
        const gameState = this.gameState
        if (gameState.competingPlayers.length <= 1) {
            return undefined
        }
        // + gameState.turnOrder.length is here to fix js modulo bug
        return gameState.competingPlayers[
            (gameState.competingPlayers.indexOf(this) - 1 + gameState.competingPlayers.length) %
                gameState.competingPlayers.length
        ]
    }

    get minionsReady() {
        return this.ready.cards.filter(c => c.isMinion()) as Minion[]
    }

    get minionsReadyUnlocked() {
        return this.minionsReady.filter(c => !c.isLocked)
    }

    get vampiresReady() {
        // Free Table has no "ready" region : every vampire this player controls
        // lives on the shared table instead, face down while still uncontrolled.
        if (this.gameState.isFreeTable && this.gameState.table) {
            return this.gameState.table.cards.filter(
                c => c.controllerOid == this.oid && c.isVampire() && !c.isFlipped,
            ) as Vampire[]
        }
        return this.ready.cards.filter(c => c.isVampire()) as Vampire[]
    }

    get vampiresReadyUnlocked() {
        return this.vampiresReady.filter(c => !c.isLocked)
    }

    get vampiresInTorpor() {
        return this.torpor.cards.filter(c => c.isVampire()) as Vampire[]
    }

    get vampiresInUncontrolled() {
        return this.uncontrolled.cards.filter(c => c.isVampire()) as Vampire[]
    }

    /**
     * Ousted at 0 pool, back in the game regaining pool ( the undo of the oust among others ) :
     * returns what it did, for the log
     */
    changePool(amount: number): Standing | null {
        const regains = this.isOusted && this.pool == 0 && amount > 0
        this.pool = Math.max(0, this.pool + amount)
        if (regains) {
            return this.regain()
        }
        if (this.pool == 0 && !this.isOusted) {
            return this.oust()
        }
        return null
    }

    // The predator gets 1 VP, 2 for the last oust ( 1 for the last one standing )
    oust(): Standing {
        const predator = this.predator ?? null
        const victoryPoints = predator ? oustVictoryPoints(this.gameState) : 0
        if (predator) {
            predator.victoryPoints += victoryPoints
        }
        this.setOusted(true)
        return { isOusted: true, predator, victoryPoints }
    }

    // The predator gives back the VP of the oust, the turn is left as it is. Back in the game,
    // the table is as at the oust : same predator, same competing players
    regain(): Standing {
        this.setOusted(false)
        const predator = this.predator ?? null
        const victoryPoints = predator ? oustVictoryPoints(this.gameState) : 0
        if (predator) {
            predator.victoryPoints -= victoryPoints
        }
        return { isOusted: false, predator, victoryPoints: -victoryPoints }
    }

    /**
     * Out of the game or back in, the active player kept : its index counts the competing players.
     * The active player leaving, the next turn starts. Back in, the turn is left as it is
     */
    setOusted(isOusted: boolean) {
        const gameState = this.gameState
        const active = gameState.activePlayer
        const activeIndex = gameState.activePlayerIndex
        this.isOusted = isOusted
        const competing = gameState.competingPlayers
        if (!active || competing.length == 0) {
            return
        }
        if (active.isOusted) {
            // The player before them, so that the next turn goes to the player after
            gameState.activePlayerIndex = (activeIndex - 1 + competing.length) % competing.length
            gameState.changeTurn(gameState.turnNumber + 1)
        } else {
            gameState.activePlayerIndex = competing.indexOf(active)
        }
    }
}
