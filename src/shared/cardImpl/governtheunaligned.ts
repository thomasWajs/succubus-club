import { ActionCardImplementation } from '@/shared/cardImpl/base.ts'
import { DisciplineLevel } from '@/shared/const/model.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { Card, CryptCard, Minion } from '@/shared/model/Card.ts'
import { Player } from '@/shared/model/Player.ts'
import { ActionProperty, Invalid, VALID } from '@/shared/types/state.ts'

export class GovernTheUnaligned extends ActionCardImplementation {
    getStealth() {
        return this.level == DisciplineLevel.SUPERIOR ? 1 : 0
    }

    get isBleed() {
        return this.level == DisciplineLevel.INFERIOR
    }

    canDeclare(actingMinion: Minion) {
        if (!this.level) {
            return Invalid('validity.usageNoLevel')
        }
        if (!this.usage.target) {
            return Invalid('validity.usageNoTarget')
        }

        if (this.level == DisciplineLevel.INFERIOR && !(this.usage.target instanceof Player)) {
            return Invalid('validity.infTargetPlayer')
        }

        if (this.level == DisciplineLevel.SUPERIOR) {
            if (!(this.usage.target instanceof Card && this.usage.target.isVampire())) {
                return Invalid('validity.supTargetVampire')
            }
            if (!this.usage.target.region.is.uncontrolled) {
                return Invalid('validity.supTargetUncontrolled')
            }
            if (actingMinion.minionAttrs.capacity <= this.usage.target.minionAttrs.capacity) {
                return Invalid('validity.supTargetYounger')
            }
        }

        return VALID
    }

    declare() {
        if (this.level == DisciplineLevel.INFERIOR) {
            gameMutations.ACTION_changeProperty.act(this.player, {
                propertyName: ActionProperty.Bleed,
                amount: 2,
            })
        }
    }

    resolve() {
        if (this.level == DisciplineLevel.SUPERIOR) {
            gameMutations.changeBlood.act(this.player, {
                card: this.usage.target as CryptCard,
                amount: 3,
            })
        }
    }
}
