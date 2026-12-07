import { Player, type Standing } from '@/shared/model/Player.ts'
import { Card, COUNTER_FIELDS, CounterColor } from '@/shared/model/Card.ts'
import { Marker } from '@/shared/const/model.ts'
import { CARD_LOG_PLACEHOLDER } from '@/shared/const/game.ts'
import { CardBaseAttribute, Invalid, VALID, Validity } from '@/shared/types/state.ts'
import { MutationSyncMode, VersioningId, VersioningTarget } from '@/shared/types/multiplayer.ts'
import { getCardAttribute, setCardAttribute } from '@/shared/state/cards/cardAttributes.ts'
import { secureNameParam } from '@/shared/state/cards/cardVisibility.ts'
import { type I18NMessage, type I18NMessageId, msg } from '@/shared/i18n/message.ts'
import { attributeMessage, logAttributeMessage, markerMessage } from '@/shared/i18n/gameMessages.ts'
import { signedAmount } from '@/shared/state/history/logEntries.ts'
import { GameState } from '@/shared/state/gameState.ts'
import { LogGroup } from '@/shared/types/history.ts'
import {
    bloodDetail,
    bloodNameMessage,
    counterDetail,
    logPlayer,
    poolDetail,
    standingDetails,
} from '@/shared/state/history/mutationLog.ts'
import {
    AnyGameMutation,
    ChangeColoredCounterParams,
    ChangeCounterMutation,
    GameMutation,
    GameMutationParams,
} from '@/shared/state/mutations/base.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'

/**
 * Change Blood/life
 */

export class ChangeBlood extends ChangeCounterMutation {
    readonly syncMode = MutationSyncMode.Merge

    getValidity() {
        const bloodName = this.params.card.bloodName

        // There's no blood outside of the play area
        if (!this.params.card.isIn.play)
            return Invalid('validity.bloodNotInPlay', {
                card: secureNameParam(this.params.card, this.author),
                blood: msg(
                    bloodName == 'life' ? 'validity.bloodName.life' : 'validity.bloodName.blood',
                ),
            })

        // Cannot get a negative blood amount
        if (this.params.card.blood + this.params.amount < 0) {
            return Invalid('validity.bloodBelowZero', {
                card: secureNameParam(this.params.card, this.author),
                blood: msg(
                    bloodName == 'life' ? 'validity.bloodName.life' : 'validity.bloodName.blood',
                ),
            })
        }

        return VALID
    }

    protected updateGameState() {
        this.params.card.changeBlood(this.params.amount)
    }

    formatForLog() {
        return msg('log.changeBlood', {
            amount: signedAmount(this.params.amount),
            blood: bloodNameMessage(this.params.card),
            card: CARD_LOG_PLACEHOLDER,
        })
    }

    formatLogDetails() {
        return [bloodDetail(this.params.card, this.params.amount)]
    }

    get logGroup(): LogGroup {
        return { key: `${this.name}-${this.params.card.oid}`, amount: this.params.amount }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changeBlood.createCancelMutation(this, {
            card: this.params.card,
            amount: this.params.amount * -1,
        })
    }
}

const COUNTER_MESSAGE_IDS: Record<CounterColor, I18NMessageId> = {
    green: 'log.detail.greenCounter',
    orange: 'log.detail.orangeCounter',
    purple: 'log.detail.purpleCounter',
}

function counterMessage(color: CounterColor): I18NMessage {
    return msg(COUNTER_MESSAGE_IDS[color])
}

/**
 * Change a colored counter (green, orange, purple)
 */

export class ChangeCounter extends ChangeCounterMutation<ChangeColoredCounterParams> {
    readonly syncMode = MutationSyncMode.Merge

    getValidity() {
        // There's no counters outside of the play area
        if (!this.params.card.isIn.play)
            return Invalid('validity.counterNotInPlay', {
                card: secureNameParam(this.params.card, this.author),
            })

        // Cannot get a negative counter amount
        if (this.params.card[COUNTER_FIELDS[this.params.color]] + this.params.amount < 0) {
            return Invalid('validity.counterBelowZero', {
                card: secureNameParam(this.params.card, this.author),
            })
        }

        return VALID
    }

    protected updateGameState() {
        const field = COUNTER_FIELDS[this.params.color]
        this.params.card[field] = Math.max(0, this.params.card[field] + this.params.amount)
    }

    formatForLog() {
        return msg('log.changeCounter', {
            amount: signedAmount(this.params.amount),
            counter: counterMessage(this.params.color),
            card: CARD_LOG_PLACEHOLDER,
        })
    }

    formatLogDetails() {
        const value = this.params.card[COUNTER_FIELDS[this.params.color]]
        return [
            counterDetail(
                counterMessage(this.params.color),
                value,
                this.params.amount,
                this.params.color,
            ),
        ]
    }

    get logGroup(): LogGroup {
        return {
            key: `${this.name}-${this.params.card.oid}-${this.params.color}`,
            amount: this.params.amount,
        }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changeCounter.createCancelMutation(this, {
            card: this.params.card,
            color: this.params.color,
            amount: this.params.amount * -1,
        })
    }
}

/**
 * Change Marker
 */
interface ChangeMarkerParams extends GameMutationParams {
    card: Card
    marker: Marker
    operation: 'Add' | 'Remove'
}

export class ChangeMarker extends GameMutation<ChangeMarkerParams> {
    readonly syncMode = MutationSyncMode.Ordered

    protected get _versioningId(): VersioningId {
        return `${VersioningTarget.Marker}-${this.params.card.oid}`
    }

    getValidity() {
        // There's no markers outside of the play area
        if (!this.params.card.isIn.play)
            return Invalid('validity.markerNotInPlay', {
                card: secureNameParam(this.params.card, this.author),
            })

        return VALID
    }

    protected updateGameState() {
        if (this.params.operation == 'Remove') {
            this.params.card.markers = this.params.card.markers.filter(
                marker => marker !== this.params.marker,
            )
        }

        if (this.params.operation == 'Add' && !this.params.card.hasMarker(this.params.marker)) {
            this.params.card.markers.push(this.params.marker)
        }
    }

    formatForLog() {
        return msg(this.params.operation == 'Add' ? 'log.markerAdd' : 'log.markerRemove', {
            marker: markerMessage(this.params.marker),
            card: CARD_LOG_PLACEHOLDER,
        })
    }

    get card() {
        return this.params.card
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changeMarker.createCancelMutation(this, {
            card: this.params.card,
            marker: this.params.marker,
            operation: this.params.operation == 'Add' ? 'Remove' : 'Add',
        })
    }
}

/**
 * Change a card attribute
 *
 * A manual override for the numeric attributes the interface can't always
 * derive : a minion's bleed, stealth, intercept and strength, a vampire's hunt,
 * votes and ballots.
 */
interface ChangeCardAttributeParams extends GameMutationParams {
    card: Card
    attribute: CardBaseAttribute
    amount: number
}

export class ChangeCardAttribute extends GameMutation<ChangeCardAttributeParams> {
    readonly syncMode = MutationSyncMode.Merge

    get card() {
        return this.params.card
    }

    getValidity() {
        const value = getCardAttribute(this.params.card, this.params.attribute)
        if (value === null) {
            return Invalid('validity.cannotEditAttribute', {
                card: secureNameParam(this.params.card, this.author),
                attribute: attributeMessage(this.params.attribute),
            })
        }
        return VALID
    }

    protected updateGameState() {
        const value = getCardAttribute(this.params.card, this.params.attribute)
        if (value !== null) {
            setCardAttribute(this.params.card, this.params.attribute, value + this.params.amount)
        }
    }

    formatForLog() {
        return msg('log.changeAttribute', {
            amount: signedAmount(this.params.amount),
            attribute: logAttributeMessage(this.params.attribute),
            card: CARD_LOG_PLACEHOLDER,
        })
    }

    formatLogDetails() {
        const value = getCardAttribute(this.params.card, this.params.attribute) ?? 0
        return [
            counterDetail(logAttributeMessage(this.params.attribute), value, this.params.amount),
        ]
    }

    get logGroup(): LogGroup {
        return {
            key: `${this.name}-${this.params.card.oid}-${this.params.attribute}`,
            amount: this.params.amount,
        }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changeCardAttribute.createCancelMutation(this, {
            card: this.params.card,
            attribute: this.params.attribute,
            amount: this.params.amount * -1,
        })
    }
}

/**
 * Change Pool
 */
interface ChangePoolParams extends GameMutationParams {
    player: Player
    amount: number
}

export class ChangePool extends GameMutation<ChangePoolParams> {
    readonly syncMode = MutationSyncMode.Merge
    // For the log : the player ousted or back in the game ( Player.changePool )
    declare public previousState: { standing?: Standing | null }

    getValidity() {
        // Cannot get a negative pool amount
        if (this.params.player.pool + this.params.amount < 0) {
            return Invalid('validity.poolBelowZero', { player: this.params.player.name })
        }

        return VALID
    }

    protected getStrictValidity(_gameState: GameState): Validity {
        if (this.params.player.oid != this.author.oid) {
            return Invalid('validity.ownPool')
        }

        return VALID
    }

    protected updateGameState() {
        this.previousState.standing = this.params.player.changePool(this.params.amount)
    }

    formatForLog() {
        return msg('log.changePool', {
            amount: signedAmount(this.params.amount),
            player: logPlayer(this.params.player),
        })
    }

    formatLogDetails() {
        return [
            poolDetail(this.params.player, this.params.amount),
            ...standingDetails(this.params.player, this.previousState.standing),
        ]
    }

    get logGroup(): LogGroup {
        return { key: `${this.name}-${this.params.player.oid}`, amount: this.params.amount }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.changePool.createCancelMutation(this, {
            player: this.params.player,
            amount: this.params.amount * -1,
        })
    }
}

/**
 * Influence : pool to blood, a transfer per blood. A negative amount is a retro ( blood back to
 * the pool ), so it groups with the influences in the log : 2 transfers per blood. The undo of
 * either is an influence too, giving back the transfers it cost
 */

function influenceTransfers(amount: number): number {
    return amount > 0 ? amount : -amount * 2
}

export class Influence extends ChangeCounterMutation {
    readonly syncMode = MutationSyncMode.Merge
    // For the log : the player ousted or back in the game ( Player.changePool )
    declare public previousState: { standing?: Standing | null }

    getValidity() {
        if (!this.params.card.canBeInfluenced()) {
            return Invalid('validity.influenceUncontrolled')
        }
        // Retro ( a negative amount ) : the blood goes back to the pool, it must be there
        if (this.params.card.blood + this.params.amount < 0) {
            return Invalid('validity.retroNotEnoughBlood')
        }
        return VALID
    }

    protected getStrictValidity(_gameState: GameState): Validity {
        if (this.params.card.controllerOid != this.author.oid) {
            return Invalid('validity.ownInfluence')
        }

        return VALID
    }

    protected updateGameState(gameState: GameState) {
        const card = this.params.card
        card.changeBlood(this.params.amount)
        this.previousState.standing = card.controller.changePool(-this.params.amount)
        // An undo has the opposite amount of the influence it undoes
        gameState.turnResources.transfers +=
            this.cancelsMutationId !== undefined ?
                influenceTransfers(-this.params.amount)
            :   -influenceTransfers(this.params.amount)
    }

    // A retro gives its size, unsigned : the log groups it with the influences all the same
    formatForLog() {
        return msg(this.params.amount < 0 ? 'log.retro' : 'log.influence', {
            count: Math.abs(this.params.amount),
            card: CARD_LOG_PLACEHOLDER,
        })
    }

    // The pool pays for the blood
    formatLogDetails() {
        return [
            bloodDetail(this.params.card, this.params.amount),
            poolDetail(this.params.card.controller, -this.params.amount),
            ...standingDetails(this.params.card.controller, this.previousState.standing),
        ]
    }

    get logGroup(): LogGroup {
        return { key: `${this.name}-${this.params.card.oid}`, amount: this.params.amount }
    }

    getCancelMutation(): AnyGameMutation {
        return gameMutations.influence.createCancelMutation(this, {
            card: this.params.card,
            amount: this.params.amount * -1,
        })
    }
}
