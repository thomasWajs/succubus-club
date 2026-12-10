/**
 * The context menu of a game with the rules engine ( GameType.Engine ) : of its entries, the table
 * keeps those that stand for a button of its own ( the blood buttons, the block, a card of the hand
 * thrown away or put at the bottom of the library, influence ), shown disabled when the decision
 * has no such move. The others are bookkeeping the engine would not take, and stay hidden.
 */

import { Card } from '@/shared/model/Card.ts'

// Whether the menu of these cards holds any entry kept : by where the first card is
export function engineMenuOpens(cards: Card[]): boolean {
    const [first] = cards
    return (
        !!first &&
        (first.isIn.uncontrolled || first.isIn.play || first.isIn.controlled || first.isIn.hand)
    )
}
