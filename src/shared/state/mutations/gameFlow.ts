import { Player } from '@/shared/model/Player.ts'
import { HALF_VICTORY_POINT, TurnSequence } from '@/shared/const/model.ts'
import { Invalid, VALID, Validity } from '@/shared/types/state.ts'
import { MutationSyncMode, VersioningId, VersioningTarget } from '@/shared/types/multiplayer.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { simpleEscapeHtml } from '@/shared/utils.ts'
import { LogDetail } from '@/shared/types/history.ts'
import { counterDetail, logPlayer } from '@/shared/state/history/mutationLog.ts'
import { signedAmount } from '@/shared/state/history/logEntries.ts'
import { msg } from '@/shared/i18n/message.ts'
import { phaseMessage } from '@/shared/i18n/gameMessages.ts'
import {
    AnyGameMutation,
    ChangeIndexParams,
    EmptyParams,
    GameMutation,
    GameMutationParams,
} from '@/shared/state/mutations/base.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'

/**
 * Change The Edge Control
 */
interface ChangeTheEdgeControlParams extends GameMutationParams {
    theEdgeController: Player | undefined
}

export class ChangeTheEdgeControl extends GameMutation<ChangeTheEdgeControlParams> {
    readonly syncMode = MutationSyncMode.Ordered
    declare public previousState: ChangeTheEdgeControlParams

    protected get _versioningId(): VersioningId {
        return `${VersioningTarget.TheEdge}`
    }

    protected updateGameState(gameState: GameState) {
        this.previousState.theEdgeController = gameState.theEdgeController
        gameState.theEdgeControllerOid = this.params.theEdgeController?.oid
    }

    formatForLog() {
        const theEdgeController = this.params.theEdgeController
        if (theEdgeController) {
            return theEdgeController.oid === this.author.oid ?
                    msg('log.takeEdge')
                :   msg('log.giveEdge', { player: logPlayer(theEdgeController) })
        } else {
            return msg('log.burnEdge')
        }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changeTheEdgeControl.createCancelMutation(this, {
            theEdgeController: this.previousState.theEdgeController,
        })
    }
}

/**
 * Withdraw : out of the game with pool left, half a VP for the player and none for the predator.
 * The undo brings them back
 */
interface WithdrawParams extends GameMutationParams {
    player: Player
    withdraws: boolean
}

export class Withdraw extends GameMutation<WithdrawParams> {
    readonly syncMode = MutationSyncMode.Merge

    getValidity() {
        const { player, withdraws } = this.params
        if (withdraws && player.isOusted) {
            return Invalid('validity.alreadyOut', { player: player.name })
        }
        return VALID
    }

    protected getStrictValidity(): Validity {
        return this.params.player.oid == this.author.oid ? VALID : Invalid('validity.ownWithdrawal')
    }

    protected updateGameState() {
        const { player, withdraws } = this.params
        player.setOusted(withdraws)
        player.victoryPoints += withdraws ? HALF_VICTORY_POINT : -HALF_VICTORY_POINT
    }

    formatForLog() {
        const player = logPlayer(this.params.player)
        return msg(this.params.withdraws ? 'log.withdrawFromGame' : 'log.backInGame', { player })
    }

    formatLogDetails() {
        const amount = this.params.withdraws ? HALF_VICTORY_POINT : -HALF_VICTORY_POINT
        return [
            counterDetail(
                msg('log.detail.victoryPoints'),
                this.params.player.victoryPoints,
                amount,
            ),
        ]
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.withdraw.createCancelMutation(this, {
            player: this.params.player,
            withdraws: !this.params.withdraws,
        })
    }
}

/**
 * Time Limit : half a VP for each player still in the game. The undo takes it back, from the same
 * players : the undo only takes back the author's last change
 */
interface TimeLimitParams extends GameMutationParams {
    reached: boolean
}

export class TimeLimit extends GameMutation<TimeLimitParams> {
    readonly syncMode = MutationSyncMode.Merge

    getValidity(gameState: GameState) {
        if (this.params.reached && gameState.isTimeLimitReached) {
            return Invalid('validity.timeLimitReached')
        }
        return VALID
    }

    protected updateGameState(gameState: GameState) {
        gameState.isTimeLimitReached = this.params.reached
        for (const player of gameState.competingPlayers) {
            player.victoryPoints += this.amount
        }
    }

    private get amount() {
        return this.params.reached ? HALF_VICTORY_POINT : -HALF_VICTORY_POINT
    }

    formatForLog() {
        return msg('log.timeLimit')
    }

    formatLogDetails(): LogDetail[] {
        const amount = signedAmount(this.amount)
        return this.gameState.competingPlayers.map(player => ({
            value: msg('log.changeVictoryPoints', { amount, player: logPlayer(player) }),
        }))
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.timeLimit.createCancelMutation(this, {
            reached: !this.params.reached,
        })
    }
}

/**
 * Change Turn / Phase
 */

export class GoToTurn extends GameMutation<ChangeIndexParams> {
    readonly syncMode = MutationSyncMode.Ordered
    declare public previousState: { turnNumber: number }

    protected get _versioningId(): VersioningId {
        return `${VersioningTarget.Turn}`
    }

    getValidity() {
        if (this.params.index < 1) {
            return Invalid('validity.invalidTurn', { number: this.params.index })
        }

        return VALID
    }

    protected updateGameState(gameState: GameState) {
        this.previousState.turnNumber = gameState.turnNumber
        gameState.changeTurn(this.params.index)
    }

    formatForLog() {
        if (this.params.index > this.previousState.turnNumber) {
            return msg('log.advanceTurn', { turn: this.gameState.turnNumber })
        } else if (this.params.index < this.previousState.turnNumber) {
            return msg('log.backTurn', { turn: this.gameState.turnNumber })
        }
        return null
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.goToTurn.createCancelMutation(this, {
            index: this.previousState.turnNumber,
        })
    }
}

export class GoToTurnPhase extends GameMutation<ChangeIndexParams> {
    readonly syncMode = MutationSyncMode.Ordered
    declare public previousState: { turnPhaseIndex: number }

    protected get _versioningId(): VersioningId {
        return `${VersioningTarget.TurnPhase}`
    }

    getValidity() {
        if (this.params.index < 0 || this.params.index >= TurnSequence.length) {
            return Invalid('validity.invalidPhase', { index: this.params.index })
        }
        return VALID
    }

    protected updateGameState(gameState: GameState) {
        this.previousState.turnPhaseIndex = gameState.turnPhaseIndex
        gameState.turnPhaseIndex = this.params.index
        gameState.action = null
        gameState.combat = null
    }

    formatForLog() {
        return msg('log.goToPhase', { phase: phaseMessage(this.gameState.turnPhase) })
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.goToTurnPhase.createCancelMutation(this, {
            index: this.previousState.turnPhaseIndex,
        })
    }
}

/**
 * Random Result ( Coin Flip / Dice Roll )
 */

export interface RandomResultParams extends GameMutationParams {
    randomType: 'coin' | 'd6'
    result: number
}

export class RandomResult extends GameMutation<RandomResultParams> {
    readonly syncMode = MutationSyncMode.Merge
    isIgnoredForCancel = true

    protected updateGameState(): void {
        // No state change - this mutation only serves as a log/broadcast event
    }

    formatForLog() {
        return this.params.randomType === 'coin' ? msg('log.coinFlip') : msg('log.diceRoll')
    }

    // The result, after a coin or a die
    formatLogDetails(): LogDetail[] {
        if (this.params.randomType === 'coin') {
            return [
                {
                    icon: 'coin',
                    value: this.params.result === 1 ? msg('log.heads') : msg('log.tails'),
                },
            ]
        }
        return [{ icon: 'dice', value: `${this.params.result}` }]
    }
}

/**
 * Secret ( hidden choice revealed simultaneously, like a bid or rock/paper/scissor )
 *
 * The secret value is kept locally by the author until it is revealed.
 * AnnounceSecret only broadcasts that a choice has been made.
 * RevealSecret broadcasts the actual value for everyone to see in the logs.
 */

export class SecretAnnounce extends GameMutation<EmptyParams> {
    readonly syncMode = MutationSyncMode.Merge
    isIgnoredForCancel = true

    protected updateGameState(): void {
        // No state change - this mutation only serves as a log/broadcast event
    }

    formatForLog() {
        return msg('log.chooseSecret')
    }
}

export interface RevealSecretParams extends GameMutationParams {
    secret: string
}

export class SecretReveal extends GameMutation<RevealSecretParams> {
    readonly syncMode = MutationSyncMode.Merge
    isIgnoredForCancel = true

    protected updateGameState(): void {
        // No state change - this mutation only serves as a log/broadcast event
    }

    formatForLog() {
        return msg('log.revealSecret')
    }

    // The secret, typed by the author : escaped
    formatLogDetails() {
        return [{ value: simpleEscapeHtml(this.params.secret) }]
    }
}
