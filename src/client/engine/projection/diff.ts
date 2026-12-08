/**
 * What a player would do by hand, to bring the game state to the engine's view : through
 * mutations, so that the log and the animations tell what happened. The display state of the
 * action and the referendum, which SC's own flow never builds in an engine game, is written
 * directly.
 */

import { GameState } from '@/shared/state/gameState.ts'
import { Player } from '@/shared/model/Player.ts'
import { Card, LibraryCard, Minion } from '@/shared/model/Card.ts'
import { AnyGameMutation, gameMutations } from '@/shared/state/gameMutations.ts'
import { applyMutation } from '@/client/state/gameMutations.ts'
import { TurnPhase, TurnSequence } from '@/shared/const/model.ts'
import { createReferendumState } from '@/shared/state/gameplay/referendumState.ts'
import {
    BlockingDecision,
    MinionAction,
    MinionActionType,
    NO_BLOCK,
    VoteCount,
    VoteSide,
} from '@/shared/types/state.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import * as logging from '@/client/logging.ts'
import { engineModeAsDisciplineUses } from '@/client/engine/labels.ts'
import { Placement } from '@/client/engine/projection/placements.ts'
import { referendumCard, referendumTerms } from '@/client/engine/projection/texts.ts'
import type { Copy, TableLookup } from '@/client/engine/types.ts'
import type { ActionView, Phase, TableView } from '@/client/engine/api.ts'

const PHASES: Record<Phase, TurnPhase | null> = {
    unlock: TurnPhase.Unlock,
    master: TurnPhase.Master,
    minion: TurnPhase.Minion,
    influence: TurnPhase.Influence,
    discard: TurnPhase.Discard,
    over: null,
    unknown: null,
}

export class TableDiff {
    // Bringing the table to the one the game was joined at : applied, not logged
    beginning = false
    // The library cards made minions here ( a created vampire, a token ) : unmade once no more
    private madeMinions = new Set<Copy>()
    // SC's VP differed from the engine's once : told once, not at each view
    private victoryPointsWarned = false
    // The mutations SC's rules would have refused, told once each ( by name and reason )
    private refusalsReported = new Set<string>()

    constructor(
        private gameState: GameState,
        private lookup: TableLookup,
    ) {}

    // The engine is the authority : its changes are applied as they come, whatever SC's rules
    // say about a user's gesture. A change SC would have refused is reported, once, to tell
    // a gap in SC's rules from a gap in the engine.
    project(mutation: AnyGameMutation) {
        const validity = mutation.canApply()
        if (!validity.isValid) {
            const refusal = `${mutation.name} : ${validity.reason}`
            if (!this.refusalsReported.has(refusal)) {
                this.refusalsReported.add(refusal)
                logging.captureMessage(`Engine game : SC would refuse ${refusal}`)
            }
        }
        if (this.beginning) {
            mutation.apply()
        } else {
            applyMutation(mutation)
        }
    }

    setProperties(placements: Map<Copy, Placement>) {
        for (const [copy, placement] of placements) {
            const card = this.lookup.card(copy)
            if (!card || !card.isIn.play) {
                continue
            }
            const author = placement.player
            if (card.blood != placement.blood) {
                this.project(
                    gameMutations.changeBlood.createMutation(author, {
                        card,
                        amount: placement.blood - card.blood,
                    }),
                )
            }
            if (card.greenCounter != placement.greenCounter) {
                this.project(
                    gameMutations.changeCounter.createMutation(author, {
                        card,
                        color: 'green',
                        amount: placement.greenCounter - card.greenCounter,
                    }),
                )
            }
            const markers = placement.markers ?? []
            for (const marker of card.markers.filter(marker => !markers.includes(marker))) {
                this.project(
                    gameMutations.changeMarker.createMutation(author, {
                        card,
                        marker,
                        operation: 'Remove',
                    }),
                )
            }
            for (const marker of markers.filter(marker => !card.hasMarker(marker))) {
                this.project(
                    gameMutations.changeMarker.createMutation(author, {
                        card,
                        marker,
                        operation: 'Add',
                    }),
                )
            }
            if (card.isLocked != placement.isLocked) {
                this.project(
                    gameMutations.setLock.createMutation(author, {
                        card,
                        newValue: placement.isLocked,
                    }),
                )
            }
            if (card.isFlipped != placement.isFlipped) {
                this.project(
                    gameMutations.setFlip.createMutation(author, {
                        card,
                        newValue: placement.isFlipped,
                    }),
                )
            }
        }
    }

    /**
     * A library card in play as a minion is one for SC too ( its menus, its
     * blood ) : a vampire created by a card ( Childe of the Revolution ), an
     * ally, a token. Unmade once it is no longer one ( burned, to the ash heap ).
     */
    setMinions(placements: Map<Copy, Placement>) {
        for (const [copy, placement] of placements) {
            const card = this.lookup.card(copy)
            const minion = placement.minion
            if (!(card instanceof LibraryCard)) {
                continue
            }
            const author = placement.player
            if (minion && minion.kind != 'vampire') {
                if (minion.kind == 'created' && !card.isVampire()) {
                    this.project(gameMutations.becomeVampire.createMutation(author, { card }))
                } else if (!card.isMinion()) {
                    this.project(gameMutations.becomeMinion.createMutation(author, { card }))
                }
                // Printed on the card that made it : known with the card, like its identity
                if (minion.capacity != null && card.isMinion()) {
                    card.minionAttrs.capacity = minion.capacity
                }
                this.madeMinions.add(copy)
            } else if (this.madeMinions.delete(copy)) {
                // An ally is a minion anywhere for SC ( see LibraryCard.initMinionAttrs )
                if (card.isVampire() || !card.isType.ally) {
                    this.project(
                        gameMutations.becomeVampireInverse.createMutation(author, { card }),
                    )
                    card.initMinionAttrs()
                }
            }
        }
        for (const copy of [...this.madeMinions]) {
            if (!placements.has(copy)) {
                this.madeMinions.delete(copy)
            }
        }
    }

    setSeats(view: TableView) {
        // The view only has the pools after the move : the losses first, so that an oust is
        // logged before the 6 pool its predator gets
        const changes = view.seats
            .map(seat => {
                const player = this.lookup.player(seat.seat)
                return { player, amount: Math.max(0, seat.pool) - player.pool }
            })
            .filter(change => change.amount != 0)
            .sort((a, b) => a.amount - b.amount)
        for (const { player, amount } of changes) {
            this.project(gameMutations.changePool.createMutation(player, { player, amount }))
        }

        const edge = view.seats.find(seat => seat.edge)
        const edgeController = edge ? this.lookup.player(edge.seat) : undefined
        if (this.gameState.theEdgeControllerOid != edgeController?.oid) {
            this.project(
                gameMutations.changeTheEdgeControl.createMutation(
                    edgeController ?? this.lookup.player(view.active),
                    { theEdgeController: edgeController },
                ),
            )
        }

        // The pool changes oust as the engine does ( Player.changePool ) : out of the game with
        // pool left is a withdrawal ( or its undo ). SC's rules give the VP the engine gives
        for (const seat of view.seats) {
            const player = this.lookup.player(seat.seat)
            if (player.isOusted != seat.ousted) {
                this.project(
                    gameMutations.withdraw.createMutation(player, {
                        player,
                        withdraws: seat.ousted,
                    }),
                )
            }
            const points = seat.vp_halves / 2
            if (player.victoryPoints == points) {
                continue
            }
            if (this.beginning) {
                // What the game gave before ( a referendum ) is not SC's rules' to guess
                player.victoryPoints = points
            } else if (!this.victoryPointsWarned) {
                this.victoryPointsWarned = true
                logging.captureMessage(
                    `Engine game : ${player.victoryPoints} VP for seat ${seat.seat}, the engine says ${points}`,
                )
            }
        }
    }

    // The time limit ends the game : half a VP for each player still in it
    reachTimeLimit() {
        if (!this.gameState.isTimeLimitReached) {
            const author = this.gameState.activePlayer ?? this.gameState.orderedPlayers[0]
            this.project(gameMutations.timeLimit.createMutation(author, { reached: true }))
        }
    }

    changeTurn(turn: number, activeSeat: number) {
        const active = this.lookup.player(activeSeat)
        if (this.gameState.turnNumber != turn) {
            this.project(gameMutations.goToTurn.createMutation(active, { index: turn }))
        }
        const activeIndex = this.gameState.competingPlayers.indexOf(active)
        if (activeIndex >= 0 && this.gameState.activePlayerIndex != activeIndex) {
            this.gameState.activePlayerIndex = activeIndex
        }
    }

    setTurn(view: TableView) {
        this.changeTurn(view.turn, view.active)
        const phase = PHASES[view.phase]
        if (phase && this.gameState.turnPhase != phase) {
            this.project(
                gameMutations.goToTurnPhase.createMutation(this.lookup.player(view.active), {
                    index: TurnSequence.indexOf(phase),
                }),
            )
        }
    }

    /**
     * The action under way, as SC's action panel shows it ( ActionInfos ) :
     * written directly, for display. The engine plays it out : SC's own
     * action flow never runs.
     */
    setAction(view: TableView) {
        const action = view.action
        useEngineStore().bleed = action?.bleed ?? null
        useEngineStore().transfers = view.transfers ?? null
        const acting = action ? this.lookup.card(action.acting) : undefined
        if (!action || !acting?.isMinion()) {
            this.gameState.action = null
            this.setTargetArrow(null)
            return
        }
        const minionAction = this.minionAction(action, acting, this.lookup.target(action.target))
        this.setTargetArrow(minionAction)
        const blocker = this.lookup.card(action.blocker)
        const decisions: BlockingDecision[] = (action.declined ?? []).map(seat => ({
            player: this.lookup.player(seat),
            block: NO_BLOCK,
        }))
        if (blocker?.isMinion()) {
            decisions.push({ player: blocker.controller, block: blocker })
        }
        const impulse = this.gameState.action?.impulsePlayer ?? acting.controller
        this.gameState.action = {
            minionAction,
            blockingDecisions: decisions,
            stealth: action.stealth,
            intercept: action.intercept ?? 0,
            bleed: action.bleed ?? 0,
            hunt: 0,
            impulsePlayer: impulse,
        }
    }

    /**
     * The arrow to the target of the action under way, as declaring it by hand draws it :
     * from the action card played from hand, else from the acting minion. The engine's
     * action is the only source of arrows : no target is declared by hand in an engine game.
     */
    private setTargetArrow(minionAction: MinionAction | null) {
        const target = minionAction?.target
        if (!minionAction || !target) {
            this.gameState.targetDeclarations = []
            return
        }
        const origin =
            minionAction.type == MinionActionType.ActionCardFromHand ?
                minionAction.card
            :   minionAction.actingMinion
        this.gameState.targetDeclarations = [{ originOid: origin.oid, targetOid: target.oid }]
    }

    private minionAction(
        action: ActionView,
        acting: Minion,
        target: Card | Player | undefined,
    ): MinionAction {
        const base = { actingMinion: acting, target } as const
        // An action card, on its way to play : played from hand, with its Disciplines and X
        const card = this.lookup.card(action.card?.copy)
        if (card) {
            const bled =
                action.kind == 'bleed' ?
                    this.lookup.player(action.bleed_target ?? action.seat)
                :   undefined
            return {
                ...base,
                target: bled ?? target,
                type: MinionActionType.ActionCardFromHand,
                card,
                usage: {
                    target: bled ?? target,
                    disciplines: engineModeAsDisciplineUses(action.mode),
                    x: action.x ?? undefined,
                },
            } as MinionAction
        }
        switch (action.kind) {
            case 'bleed':
                return {
                    ...base,
                    type: MinionActionType.Bleed,
                    target: this.lookup.player(action.bleed_target ?? action.seat),
                } as MinionAction
            case 'hunt':
                return { ...base, type: MinionActionType.Hunt } as MinionAction
            case 'leave_torpor':
                return { ...base, type: MinionActionType.LeaveTorpor } as MinionAction
            case 'rescue':
                return { ...base, type: MinionActionType.RescueFromTorpor } as MinionAction
            case 'diablerie':
                return { ...base, type: MinionActionType.Diablerize } as MinionAction
        }
        // Granted by a card in play, or by the minion itself
        return {
            ...base,
            type: MinionActionType.ActionInPlay,
            card: this.lookup.card(action.source) ?? acting,
        } as MinionAction
    }

    setReferendum(view: TableView) {
        const referendum = view.referendum
        useEngineStore().terms = referendumTerms(view, this.lookup)
        // What passing does : the card's text
        useEngineStore().referendumText =
            referendum ? (referendumCard(view, this.lookup)?.text ?? '') : ''
        if (!referendum) {
            this.gameState.referendum = null
            return
        }
        const state = createReferendumState()
        const side = (favor: boolean) => (favor ? VoteSide.InFavour : VoteSide.Against)
        for (const vote of referendum.votes.filter(v => !v.canceled)) {
            const vampire = vote.source == 'vampire' ? this.lookup.card(vote.copy) : undefined
            if (vampire) {
                const cast = state.votes[vampire.oid]
                state.votes[vampire.oid] = {
                    side: side(vote.favor),
                    amount: (cast?.amount ?? 0) + vote.n,
                }
                continue
            }
            const player = this.lookup.player(vote.seat)
            const votes: VoteCount = state.playerVotes[player.oid] ?? {
                [VoteSide.InFavour]: 0,
                [VoteSide.Against]: 0,
            }
            votes[side(vote.favor)] += vote.n
            state.playerVotes[player.oid] = votes
        }
        this.gameState.referendum = state
    }
}
