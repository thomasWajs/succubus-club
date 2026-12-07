import { Card, Minion } from '@/shared/model/Card.ts'
import { CARD_LOG_PLACEHOLDER } from '@/shared/const/game.ts'
import { type I18NMessage, msg } from '@/shared/i18n/message.ts'
import { logAttributeMessage } from '@/shared/i18n/gameMessages.ts'
import { signedAmount } from '@/shared/state/history/logEntries.ts'
import {
    ActionModifier,
    ActionProperty,
    ActionState,
    ANY_PLAYER,
    Invalid,
    LibraryCardUsage,
    MinionAction,
    MinionActionType,
    NO_ACTION_MODIFIER,
    NO_BLOCK,
    NO_REACTION,
    TargetDeclaration,
    VALID,
} from '@/shared/types/state.ts'
import { MutationSyncMode } from '@/shared/types/multiplayer.ts'
import {
    createActionState,
    endAction,
    getBlockingMinion,
    passImpulse,
    regainImpulse,
} from '@/shared/state/gameplay/actionState.ts'
import { createCombatState, inflictDamage } from '@/shared/state/gameplay/combatState.ts'
import * as actions from '@/shared/state/gameplay/minionActions.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { disciplineUsesImg } from '@/shared/disciplineIcons.ts'
import { LogGroup } from '@/shared/types/history.ts'
import {
    ActionLineFold,
    counterDetail,
    declarationLogMessage,
    logActionName,
    logRevealedCard,
} from '@/shared/state/history/mutationLog.ts'
import {
    AnyGameMutation,
    EmptyParams,
    GameMutation,
    GameMutationParams,
} from '@/shared/state/mutations/base.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'

/**
 * Action: Change action value
 */

interface ChangeActionPropertyParams extends GameMutationParams {
    propertyName: ActionProperty
    amount: number
}

export class ChangeActionProperty extends GameMutation<ChangeActionPropertyParams> {
    readonly syncMode = MutationSyncMode.Merge

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        if (!gameState.action) {
            throw new Error('gameState.action is null')
        }
        gameState.action[this.params.propertyName] += this.params.amount
    }

    formatForLog() {
        return msg('log.actionProperty', {
            amount: signedAmount(this.params.amount),
            property: logAttributeMessage(this.params.propertyName),
        })
    }

    formatLogDetails() {
        const action = this.gameState.action
        if (!action) {
            return null
        }
        const value = action[this.params.propertyName]
        return [
            counterDetail(logAttributeMessage(this.params.propertyName), value, this.params.amount),
        ]
    }

    get logGroup(): LogGroup {
        return { key: `${this.name}-${this.params.propertyName}`, amount: this.params.amount }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.ACTION_changeProperty.createCancelMutation(this, {
            propertyName: this.params.propertyName,
            amount: this.params.amount * -1,
        })
    }
}

/**
 * Action: Declare action
 */

interface DeclareActionParams extends GameMutationParams {
    minionAction: MinionAction
}

export class DeclareAction extends GameMutation<DeclareActionParams> {
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        return this.gameState.activePlayer
    }

    get card(): Card | null {
        return this.params.minionAction.actingMinion
    }

    getValidity(gameState: GameState) {
        return gameState.action ? Invalid('validity.actionInProgress') : VALID
    }

    protected updateGameState(gameState: GameState) {
        this.params.minionAction.actingMinion.lock()
        gameState.action = createActionState(this.params.minionAction)
        actions.declare(this.params.minionAction)
    }

    formatForLog() {
        return declarationLogMessage(this.params.minionAction)
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.ACTION_declareActionInverse.createCancelMutation(this, {
            minionAction: this.params.minionAction,
        })
    }
}

export class DeclareActionInverse extends GameMutation<DeclareActionParams> {
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        return this.params.minionAction.actingMinion.controller
    }

    protected updateGameState(gameState: GameState) {
        this.params.minionAction.actingMinion.unlock()
        gameState.action = null
    }

    formatForLog() {
        return msg('log.withdrawAction', { action: logActionName(this.params.minionAction) })
    }
}

/**
 * Action: Update usage
 *
 * Refine the usage ( declared disciplines and/or target ) of the action card
 * currently in progress. Declaration is non-blocking, so the acting player fills
 * this in ( or amends it ) after the action itself is declared, and may keep
 * changing it while the action lasts. Each change is its own appended mutation,
 * consistent with the append-only history.
 */
interface UpdateActionUsageParams extends GameMutationParams {
    usage: LibraryCardUsage
}

export class UpdateActionUsage extends GameMutation<UpdateActionUsageParams> {
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        return this.gameState.activePlayer
    }

    get card(): Card | null {
        const minionAction = this.gameState.action?.minionAction
        return minionAction?.type == MinionActionType.ActionCardFromHand ? minionAction.card : null
    }

    getValidity(gameState: GameState) {
        if (!gameState.action) {
            return Invalid('validity.duringAction')
        }
        if (gameState.action.minionAction.type != MinionActionType.ActionCardFromHand) {
            return Invalid('validity.usageActionCardOnly')
        }
        return VALID
    }

    protected updateGameState(gameState: GameState) {
        const minionAction = gameState.action?.minionAction
        if (!minionAction || minionAction.type != MinionActionType.ActionCardFromHand) {
            throw new Error('No action card in progress')
        }
        this.previousState.usage = minionAction.usage
        minionAction.usage = this.params.usage
        minionAction.target = this.params.usage.target
    }

    // The whole declaration again, with the new usage : it replaces the text of the declaration
    // line
    formatForLog() {
        const minionAction = this.gameState.action?.minionAction
        if (!minionAction || minionAction.type != MinionActionType.ActionCardFromHand) {
            return null
        }
        return declarationLogMessage(minionAction)
    }

    get actionLineFold(): ActionLineFold {
        return 'replace'
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.ACTION_updateUsage.createCancelMutation(this, {
            usage: this.previousState.usage as LibraryCardUsage,
        })
    }
}

/**
 * Action: Declare action modifier
 */

interface DeclareActionModifierParams extends GameMutationParams {
    actionModifier: ActionModifier | typeof NO_ACTION_MODIFIER
}

export class DeclareActionModifier extends GameMutation<DeclareActionModifierParams> {
    _isUserCancellable = false
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        return this.gameState.activePlayer
    }

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        if (!gameState.action) {
            throw new Error('gameState.action is null')
        }
        passImpulse(gameState)
    }

    formatForLog() {
        if (this.params.actionModifier === NO_ACTION_MODIFIER) {
            return msg('log.noActionModifier')
        } else {
            const am = this.params.actionModifier
            return msg('log.declareModifier', {
                card: logRevealedCard(am.card),
                usage: disciplineUsesImg(am.usage.disciplines ?? []) + actions.usageXLog(am.usage),
            })
        }
    }

    get card() {
        return this.params.actionModifier == NO_ACTION_MODIFIER ?
                null
            :   this.params.actionModifier.card
    }
}

/**
 * Action: Declare block
 */

interface DeclareBlockParams extends GameMutationParams {
    // A minion attempting the block, NO_BLOCK to decline, or null to end the
    // block ( remove this player's decision, back to "no decision yet" ).
    block: Minion | typeof NO_BLOCK | null
}

export class DeclareBlock extends GameMutation<DeclareBlockParams> {
    readonly syncMode = MutationSyncMode.Exclusive
    // The decision of the blocking player before this one, null when they had none
    declare public previousState: { block: Minion | typeof NO_BLOCK | null }

    get allowedPlayer() {
        // Relax the rules here, we don't handle impulse in multiplayer
        // return this.gameState.action?.impulsePlayer ?? null
        return ANY_PLAYER
    }

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        if (!gameState.action) {
            throw new Error('gameState.action is null')
        }
        const block = this.params.block
        // The block decision belongs to the minion's controller, else the author.
        const blockingPLayer = block instanceof Card ? block.controller : this.author

        const decisions = gameState.action.blockingDecisions
        const index = decisions.findIndex(decision => decision.player.oid == blockingPLayer.oid)
        this.previousState.block = index >= 0 ? decisions[index].block : null

        if (block === null) {
            // End block : drop this player's decision entirely.
            if (index >= 0) {
                decisions.splice(index, 1)
            }
        } else if (index >= 0) {
            // One decision per player : a player revising their choice overwrites it.
            decisions[index].block = block
        } else {
            decisions.push({ player: blockingPLayer, block })
        }

        // Seed the action intercept from the attempting minion, or reset it once
        // no minion is attempting the block anymore.
        if (block instanceof Card) {
            gameState.action.intercept = block.minionAttrs.intercept
        } else if (!getBlockingMinion(gameState)) {
            gameState.action.intercept = 0
        }

        regainImpulse(gameState)
    }

    formatForLog() {
        if (this.params.block === null) {
            return msg('log.endBlock')
        } else if (this.params.block === NO_BLOCK) {
            return msg('log.noBlock')
        } else {
            return msg('log.attemptBlock', { card: CARD_LOG_PLACEHOLDER })
        }
    }

    get card() {
        return this.params.block instanceof Card ? this.params.block : null
    }

    // Declares the previous decision again : the intercept is derived from it the same way.
    // Without a previous decision, null drops the decision of the player.
    getCancelMutation(): AnyGameMutation {
        return gameMutations.ACTION_declareBlock.createCancelMutation(this, {
            block: this.previousState.block,
        })
    }
}

/**
 * Action: Declare reaction
 */

interface DeclareReactionParams extends GameMutationParams {
    reaction: Card | typeof NO_REACTION
}

export class DeclareReaction extends GameMutation<DeclareReactionParams> {
    _isUserCancellable = false
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        // Relax the rules here, we don't handle impulse in multiplayer
        // return this.gameState.action?.impulsePlayer ?? null
        return ANY_PLAYER
    }

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        if (!gameState.action) {
            throw new Error('gameState.action is null')
        }
        passImpulse(gameState)
    }

    formatForLog() {
        if (this.params.reaction === NO_REACTION) {
            return msg('log.noReaction')
        } else {
            return msg('log.react', { card: CARD_LOG_PLACEHOLDER })
        }
    }

    get card() {
        return this.params.reaction == NO_REACTION ? null : this.params.reaction
    }
}

/**
 * Action: End action
 */

export class EndAction extends GameMutation<EmptyParams> {
    readonly syncMode = MutationSyncMode.Merge
    // The action and its target arrows are kept to bring them back on cancel
    declare public previousState: {
        actionName: I18NMessage | string
        action: ActionState
        targetDeclarations: TargetDeclaration[]
    }

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        // Store for use formatForLog()
        if (gameState.action) {
            this.previousState.actionName = logActionName(gameState.action.minionAction)
            this.previousState.action = gameState.action
            this.previousState.targetDeclarations = gameState.targetDeclarations
        }

        endAction(gameState)
    }

    formatForLog() {
        return msg('log.endAction', { action: this.previousState.actionName })
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.ACTION_endActionInverse.createCancelMutation(this, {
            action: this.previousState.action,
            targetDeclarations: this.previousState.targetDeclarations,
        })
    }
}

// This is only for cancel : the action comes back as it was ( stealth, bleed, blocks... ),
// which declaring it again would not
interface EndActionInverseParams extends GameMutationParams {
    action: ActionState
    targetDeclarations: TargetDeclaration[]
}

export class EndActionInverse extends GameMutation<EndActionInverseParams> {
    readonly syncMode = MutationSyncMode.Merge

    getValidity(gameState: GameState) {
        return gameState.action ? Invalid('validity.actionInProgress') : VALID
    }

    protected updateGameState(gameState: GameState) {
        const action = this.params.action
        gameState.action = { ...action, blockingDecisions: [...action.blockingDecisions] }
        gameState.targetDeclarations = [...this.params.targetDeclarations]
    }

    formatForLog() {
        return msg('log.resumeAction', {
            action: logActionName(this.params.action.minionAction),
        })
    }
}

/**
 * Action: Resolve action
 */

export class ResolveAction extends GameMutation<EmptyParams> {
    _isUserCancellable = false
    readonly syncMode = MutationSyncMode.Exclusive
    declare public previousState: { actionName: I18NMessage | string }

    get allowedPlayer() {
        return this.gameState.activePlayer
    }

    getValidity(gameState: GameState) {
        return gameState.action ? VALID : Invalid('validity.duringAction')
    }

    protected updateGameState(gameState: GameState) {
        if (!gameState.action) {
            throw new Error('gameState.action is null')
        }
        // Store for use formatForLog()
        this.previousState.actionName = logActionName(gameState.action.minionAction)
        actions.resolve(gameState.action.minionAction)
        gameState.action = null
    }

    formatForLog() {
        return msg('log.resolveAction', { action: this.previousState.actionName })
    }
}

/**
 * Action: Resolve block
 */

export class ResolveBlock extends GameMutation<EmptyParams> {
    _isUserCancellable = false
    readonly syncMode = MutationSyncMode.Exclusive

    get allowedPlayer() {
        // Relax the rules here, we don't handle impulse in multiplayer
        // return this.gameState.activePlayer
        return ANY_PLAYER
    }

    getValidity(gameState: GameState) {
        if (!gameState.action) {
            return Invalid('validity.duringAction')
        }

        if (!getBlockingMinion(gameState)) {
            return Invalid('validity.needBlockingMinion')
        }
        return VALID
    }

    protected updateGameState(gameState: GameState) {
        const action = gameState.action
        const blockingMinion = getBlockingMinion(gameState)

        if (!action) {
            throw new Error('gameState.action is null')
        }
        if (!gameState.activePlayer) {
            throw new Error('gameState.activePlayer is null')
        }
        if (!blockingMinion) {
            throw new Error('blockingMinion is null')
        }

        // Successful block
        if (action.intercept >= action.stealth) {
            this.previousState.isBlockSuccessful = true
            blockingMinion.lock()

            // start combat
            gameState.combat = createCombatState(action.minionAction.actingMinion, blockingMinion)

            /**
             * VERY TEMPORARY, handle combat as two hand strike for 1
             */
            inflictDamage(gameState.combat.acting, 1)
            inflictDamage(gameState.combat.defending, 1)
            gameState.combat = null
            /**
             * END OF TEMPORARY
             */

            gameState.action = null
        }
        // Failed block
        else {
            this.previousState.isBlockSuccessful = false

            action.blockingDecisions = []
            action.impulsePlayer = gameState.activePlayer
            action.intercept = 0
        }
    }

    formatForLog() {
        return this.previousState.isBlockSuccessful ?
                msg('log.blockSuccessful')
            :   msg('log.blockFailed')
    }
}
