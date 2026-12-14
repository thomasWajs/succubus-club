/**
 * What a player would do by hand, to bring the game state to the engine's view : through
 * mutations, so that the log and the animations tell what happened. The display state of the
 * action and the referendum, which SC's own flow never builds in an engine game, is written
 * directly.
 */

import { GameState } from '@/shared/state/gameState.ts'
import { msg } from '@/shared/i18n/message.ts'
import type { I18NMessage, I18NMessageId } from '@/shared/i18n/message.ts'
import { cardLogRef } from '@/shared/const/game.ts'
import { secureLogDetails } from '@/shared/state/history/logEntries.ts'
import { Player } from '@/shared/model/Player.ts'
import { Card, LibraryCard, Minion } from '@/shared/model/Card.ts'
import { AnyGameMutation, GameMutationName, gameMutations } from '@/shared/state/gameMutations.ts'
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
import { useHistoryStore } from '@/client/store/history.ts'
import type { LogWindowKind, LogWindowMarker } from '@/shared/types/history.ts'
import * as logging from '@/client/logging.ts'
import { engineModeAsDisciplineUses } from '@/client/engine/labels.ts'
import { Placement } from '@/client/engine/projection/placements.ts'
import { referendumCard, referendumTerms } from '@/client/engine/projection/texts.ts'
import type { Copy, TableLookup } from '@/client/engine/types.ts'
import type { ActionView, CauseRule, Phase, TableView } from '@/client/engine/api.ts'

const PHASES: Record<Phase, TurnPhase | null> = {
    unlock: TurnPhase.Unlock,
    master: TurnPhase.Master,
    minion: TurnPhase.Minion,
    influence: TurnPhase.Influence,
    discard: TurnPhase.Discard,
    over: null,
    unknown: null,
}

// The mutations a card played asks as its costs, logged between its play and its resolution
const COST_MUTATIONS: GameMutationName[] = ['changePool', 'changeBlood', 'changeCounter', 'setLock']

// What a change of pool, blood or counters comes from : a card, as a cost it paid or as its effect,
// or a rule of the game
export type Reason = { card: Card; isCost: boolean } | { rule: CauseRule }

// The rules told in the log. The others have a line of their own ( influence, oust, withdrawal )
const RULE_MESSAGES: Partial<Record<CauseRule, I18NMessageId>> = {
    diablerie: 'log.detail.causeDiablerie',
    strikes: 'log.detail.causeStrikes',
    edge: 'log.detail.causeEdge',
    contest: 'log.detail.causeContest',
    disease: 'log.detail.causeDisease',
    capacity: 'log.detail.causeCapacity',
    vote: 'log.detail.causeVote',
}

export class TableDiff {
    // Bringing the table to the one the game was joined at : applied, not logged
    beginning = false
    // The library cards made minions here ( a created vampire, a token ) : unmade once no more
    private madeMinions = new Set<Copy>()
    // SC's standing ( out of the game or not ) differed from the engine's once : told once
    private standingReported = false
    // The mutations SC's rules would have refused, told once each ( by name and reason )
    private refusalsReported = new Set<string>()

    constructor(
        private gameState: GameState,
        private lookup: TableLookup,
    ) {}

    // What the engine says of a moment, in its own words : a line of the log, where no mutation tells
    // it. Not at the beginning, which logs nothing
    say(text: string, seat: number, window?: LogWindowMarker) {
        if (!this.beginning) {
            useHistoryStore().addEngineText(text, this.lookup.player(seat), window)
        }
    }

    // Whether the log has a window of this kind in progress ( the engine does not tell a
    // referendum begins )
    isWindowOpen(kind: LogWindowKind): boolean {
        return useHistoryStore().isWindowOpen(kind)
    }

    /**
     * A card resolving right after it was played : the line of its play is above, with only its
     * costs ( pool, blood, counters, a lock ) after it. What it does, when it says more than that
     * it resolves, goes in that line as a detail ; false when the card did not resolve right
     * after, which `say` tells in a line of its own
     */
    resolvesAfterPlay(card: Card, effects?: string): boolean {
        const history = useHistoryStore()
        const entries = history.logEntries
        for (let i = entries.length - 1; i >= 0; i--) {
            const entry = entries[i]
            if (entry.mutationName == 'moveCardToRegion' && entry.card?.oid == card.oid) {
                if (effects && !this.beginning) {
                    history.addLogDetail(entry, { value: effects })
                }
                return true
            }
            if (!entry.mutationName || !COST_MUTATIONS.includes(entry.mutationName)) {
                return false
            }
        }
        return false
    }

    // The engine is the authority : its changes are applied as they come, whatever SC's rules
    // say about a user's gesture. A change SC would have refused is reported, once, to tell
    // a gap in SC's rules from a gap in the engine. `silent` : the engine told it in words
    // already ( see `say` ), the log would tell it twice
    project(mutation: AnyGameMutation, silent = false, reason?: Reason) {
        const validity = mutation.canApply()
        if (!validity.isValid) {
            const refusal = `${mutation.name} : ${validity.reason}`
            if (!this.refusalsReported.has(refusal)) {
                this.refusalsReported.add(refusal)
                logging.captureMessage(`Engine game : SC would refuse ${refusal}`)
            }
        }
        if (this.beginning || silent) {
            mutation.apply()
        } else {
            applyMutation(mutation)
            if (reason) {
                this.tellReason(mutation, reason)
            }
        }
    }

    // What made a change ( "by Whisper", "for Freak Drive" ), a detail of the line the change was
    // just logged in. The cause is part of what the line counts : changes of another cause have a
    // line of their own
    private tellReason(mutation: AnyGameMutation, reason: Reason) {
        const history = useHistoryStore()
        const entry = history.logEntries.at(-1)
        if (!entry || entry.mutationId !== mutation.id) {
            return
        }
        let message: I18NMessage
        let key: string
        if ('rule' in reason) {
            const id = RULE_MESSAGES[reason.rule]
            if (!id) {
                return
            }
            message = msg(id)
            key = reason.rule
        } else {
            // A card's own counters say no more by naming it again
            if (entry.card?.oid === reason.card.oid) {
                return
            }
            message = msg(reason.isCost ? 'log.detail.causeCost' : 'log.detail.causeEffect', {
                card: cardLogRef(reason.card.oid),
            })
            key = `${reason.isCost ? 'cost' : 'effect'}-${reason.card.oid}`
        }
        const [detail] = secureLogDetails([{ value: message }], this.gameState) ?? []
        history.addLogDetail(entry, detail, key)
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
        // The pools the events did not tell ( the table joined, an undo )
        for (const seat of view.seats) {
            const player = this.lookup.player(seat.seat)
            const amount = Math.max(0, seat.pool) - player.pool
            if (amount != 0) {
                this.project(gameMutations.changePool.createMutation(player, { player, amount }))
            }
        }

        this.changeEdge(view.seats.find(seat => seat.edge)?.seat, view.active)
        this.setStanding(view)
    }

    // The Edge goes to a seat ( none : burned ), told by `author` when no one holds it
    changeEdge(seat: number | undefined, author: number) {
        const controller = seat === undefined ? undefined : this.lookup.player(seat)
        if (this.gameState.theEdgeControllerOid != controller?.oid) {
            this.project(
                gameMutations.changeTheEdgeControl.createMutation(
                    controller ?? this.lookup.player(author),
                    { theEdgeController: controller },
                ),
            )
        }
    }

    /**
     * Who is out of the game, and the victory points : the engine's, written as they are. The log
     * told what the events told ( a withdrawal, see narration.ts ) and what SC's pool rules do ( an
     * oust, with its VP ) ; what the engine counts beyond ( a referendum, ousts at once ) is not
     * SC's rules' to guess. A seat out of the game the log did not tell is a gap, told once
     */
    private setStanding(view: TableView) {
        for (const seat of view.seats) {
            const player = this.lookup.player(seat.seat)
            if (player.isOusted != seat.ousted) {
                if (!this.beginning && !this.standingReported) {
                    this.standingReported = true
                    logging.captureMessage(
                        `Engine game : seat ${seat.seat} is ${seat.ousted ? 'out of' : 'in'} the game for the engine, not for SC`,
                    )
                }
                player.isOusted = seat.ousted
            }
            player.victoryPoints = seat.vp_halves / 2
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
        this.changePhase(view.phase, view.active)
    }

    changePhase(phase: Phase, activeSeat: number) {
        const turnPhase = PHASES[phase]
        if (turnPhase && this.gameState.turnPhase != turnPhase) {
            this.project(
                gameMutations.goToTurnPhase.createMutation(this.lookup.player(activeSeat), {
                    index: TurnSequence.indexOf(turnPhase),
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
        const engine = useEngineStore()
        engine.transfers = view.transfers ?? null
        engine.transfersTotal =
            engine.transfers === null ?
                null
            :   Math.max(engine.transfersTotal ?? 0, engine.transfers)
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
        const engine = useEngineStore()
        engine.terms = referendumTerms(view, this.lookup)
        // What passing does : the card's text
        engine.referendumText = referendum ? (referendumCard(view, this.lookup)?.text ?? '') : ''
        engine.referendumStep = referendum?.step ?? null
        engine.referendumSource =
            referendum ?
                ((this.lookup.card(referendum.calling) ?? referendumCard(view, this.lookup))?.oid ??
                null)
            :   null
        engine.referendumTally =
            referendum ?
                {
                    [VoteSide.InFavour]: referendum.votes_for,
                    [VoteSide.Against]: referendum.votes_against,
                }
            :   null
        engine.referendumBallots =
            referendum ?
                {
                    [VoteSide.InFavour]: referendum.ballots_for ?? 0,
                    [VoteSide.Against]: referendum.ballots_against ?? 0,
                }
            :   null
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
