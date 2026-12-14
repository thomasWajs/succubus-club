<template>
    <CentralPanel
        class="referendum-infos"
        :class="{ 'shift-top': gameState.isEngine }"
    >
        <!-- Tab popping out of the panel's top edge, in the space above the box -->
        <span class="referendum-title">{{ t('referendum.title') }}</span>

        <div class="referendum-body">
            <!--
            Left column : votes that don't come from a vampire, one row per
            Methuselah. Only your own row is editable, everyone announces their
            own. Its width is content-driven and stable, which is what keeps the
            tally on the right from moving as the panel changes state.
            -->
            <div class="methuselah-votes">
                <span class="methuselah-votes-title">{{ t('referendum.methuselahVotes') }}</span>

                <span class="methuselah-votes-header">{{ t('referendum.inFavour') }}</span>
                <span class="methuselah-votes-header">{{ t('referendum.against') }}</span>

                <template
                    v-for="row in methuselahVoteRows"
                    :key="row.player.oid"
                >
                    <span
                        class="inline-player-name methuselah-votes-player"
                        :style="playerTagStyle(row.player)"
                    >
                        {{ row.player.shortName }}
                    </span>

                    <span class="methuselah-votes-cell">
                        <PropertyStepper
                            v-if="row.isSelf"
                            :readOnly="gameState.isEngine"
                            :value="row.votes[VoteSide.InFavour]"
                            @change="changePlayerVotes(row.player, VoteSide.InFavour, $event)"
                        />

                        <template v-else>{{ row.votes[VoteSide.InFavour] }}</template>
                    </span>

                    <span class="methuselah-votes-cell">
                        <PropertyStepper
                            v-if="row.isSelf"
                            :readOnly="gameState.isEngine"
                            :value="row.votes[VoteSide.Against]"
                            @change="changePlayerVotes(row.player, VoteSide.Against, $event)"
                        />

                        <template v-else>{{ row.votes[VoteSide.Against] }}</template>
                    </span>
                </template>
            </div>

            <!-- Right column : the tally, the panel's headline, and the controls -->
            <div class="referendum-summary">
                <!-- Same two columns as the tally, so each button sits right above its counter -->
                <div class="referendum-bulk-votes">
                    <div class="bulk-votes-side">
                        <button
                            class="game-button small"
                            :disabled="nothingToCast(VoteSide.InFavour)"
                            :style="{ fontSize: `${fittedFontSize(allInFavourText, 12.8, 20)}px` }"
                            @click="castAllVotes(VoteSide.InFavour)"
                        >
                            {{ allInFavourText }}
                        </button>
                    </div>

                    <div class="bulk-votes-side">
                        <button
                            class="game-button small"
                            :disabled="nothingToCast(VoteSide.Against)"
                            :style="{ fontSize: `${fittedFontSize(allAgainstText, 12.8, 20)}px` }"
                            @click="castAllVotes(VoteSide.Against)"
                        >
                            {{ allAgainstText }}
                        </button>
                    </div>
                </div>

                <div class="referendum-tally">
                    <div
                        class="tally-side in-favour"
                        :class="{ 'is-winner': winningSide == VoteSide.InFavour }"
                    >
                        <span class="tally-amount">{{ tally[VoteSide.InFavour] }}</span>
                        <span class="tally-label">{{ t('referendum.inFavour') }}</span>
                    </div>

                    <div
                        class="tally-side against"
                        :class="{ 'is-winner': winningSide == VoteSide.Against }"
                    >
                        <span class="tally-amount">{{ tally[VoteSide.Against] }}</span>
                        <span class="tally-label">{{ t('referendum.against') }}</span>
                    </div>
                </div>

                <!--
                Priscii subreferendum : always on the panel so the room is
                reserved, whether ballots were cast or not. Once a side carries
                it, its count is highlighted and the grant it earns is spelled
                out at the end of the line.
                -->
                <div class="subreferendum">
                    <span class="subreferendum-title">{{ t('referendum.priscii') }}</span>

                    <span
                        class="subreferendum-side in-favour"
                        :class="{ 'is-winner': subWinner == VoteSide.InFavour }"
                    >
                        {{ t('referendum.subInFavour', { count: subTally[VoteSide.InFavour] }) }}
                    </span>

                    <span
                        class="subreferendum-side against"
                        :class="{ 'is-winner': subWinner == VoteSide.Against }"
                    >
                        {{ t('referendum.subAgainst', { count: subTally[VoteSide.Against] }) }}
                    </span>

                    <span
                        v-if="subWinner"
                        class="subreferendum-grant"
                    >
                        {{ t('referendum.grants', { count: SUBREFERENDUM_VOTE_GRANT }) }}
                    </span>
                </div>

                <div
                    v-if="!gameState.isEngine"
                    class="referendum-controls"
                >
                    <!--
                    Fixed slots : the Interrupt button takes the place of the
                    Last call button, and the countdown takes the room between
                    the two buttons, so nothing moves when a last call starts
                    or stops.
                    -->
                    <template v-if="lastCallPending">
                        <button
                            class="game-button small"
                            :style="{
                                fontSize: `${fittedFontSize(t('referendum.interrupt'), 13, 12)}px`,
                            }"
                            @click="gameMutations.REFERENDUM_interruptLastCall.actSelf({})"
                        >
                            {{ t('referendum.interrupt') }}
                        </button>
                    </template>

                    <button
                        v-else
                        class="game-button small"
                        :style="{
                            fontSize: `${fittedFontSize(t('referendum.lastCall'), 13, 12)}px`,
                        }"
                        @click="startLastCall"
                    >
                        {{ t('referendum.lastCall') }}
                    </button>

                    <span
                        v-if="lastCallPending"
                        class="last-call-countdown"
                        :style="{ fontSize: `${fittedFontSize(countdownText, 17, 13)}px` }"
                    >
                        {{ countdownText }}
                    </span>

                    <button
                        class="game-button small is-danger"
                        :style="{ fontSize: `${fittedFontSize(t('referendum.end'), 13, 14)}px` }"
                        @click="gameMutations.REFERENDUM_close.actSelf({})"
                    >
                        {{ t('referendum.end') }}
                    </button>
                </div>
            </div>
        </div>

        <!-- What the engine asks of the player while it is voted on : the votes of no vampire... -->
        <EngineChoices
            v-if="gameState.isEngine"
            embedded
        />
    </CentralPanel>
</template>

<script setup lang="ts">
/**
 * Tally of an ongoing referendum.
 *
 * The panel is a scoreboard, not a referee : votes are announced by the players
 * through the vote boxes sitting next to their vampires, and through the
 * Methuselah vote steppers here for everything that has no vampire behind it
 * ( burning the edge, discarding a political card, activating a card in play ).
 * The only thing settled here is the last call, and even that is only a display
 * : the countdown runs off the shared lastCallStartTime, so each client reaches
 * the same outcome without any further broadcast.
 *
 * The whole panel has to fit the central box, which is short, hence the two
 * columns : one row per Methuselah on the left, the tally and its controls on
 * the right.
 */
import { computed, onUnmounted, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { fittedFontSize } from '@/client/i18n/fit.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineVoteAll } from '@/client/engine/session.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { ReferendumState, type VoteCount, VoteSide } from '@/shared/types/state.ts'
import {
    getCastBallot,
    getCastVote,
    getLastCallRemainingTime,
    getPlayerVotes,
    getWinningSide,
    isBallotVampire,
    isLastCallOver,
    SUBREFERENDUM_VOTE_GRANT,
    tallySubReferendum,
    tallyVotes,
    winnerOfSubReferendum,
} from '@/shared/state/gameplay/referendumState.ts'
import { Player } from '@/shared/model/Player.ts'
import PropertyStepper from '@/client/ui/components/PropertyStepper.vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import EngineChoices from '@/client/ui/ingame/engine/EngineChoices.vue'
import { playerTagStyle } from '@/client/colors.ts'

const props = defineProps<{
    referendum: ReferendumState
}>()

const gameState = useGameStateStore()
const engine = useEngineStore()
const players = usePlayersStore()

/**
 * Last call countdown
 *
 * We only tick while a countdown is actually running, and stop as soon as it
 * is over : there is nothing left to refresh once the outcome is settled.
 */

const LAST_CALL_TICK = 100

const now = ref(Date.now())
let tickInterval: ReturnType<typeof setInterval> | undefined

function stopTick() {
    clearInterval(tickInterval)
    tickInterval = undefined
}

watch(
    () => props.referendum.lastCallStartTime,
    lastCallStartTime => {
        stopTick()
        now.value = Date.now()

        if (lastCallStartTime === null) {
            return
        }

        tickInterval = setInterval(() => {
            now.value = Date.now()
            if (isLastCallOver(props.referendum, now.value)) {
                stopTick()
            }
        }, LAST_CALL_TICK)
    },
    { immediate: true },
)

onUnmounted(stopTick)

const outcomeReached = computed(() => isLastCallOver(props.referendum, now.value))

const lastCallPending = computed(
    () => props.referendum.lastCallStartTime !== null && !outcomeReached.value,
)

const remainingSeconds = computed(() =>
    Math.ceil(getLastCallRemainingTime(props.referendum, now.value) / 1000),
)

// A long text, once translated, shrinks so it doesn't push the End button
const countdownText = computed(() =>
    t('referendum.lastCallCountdown', { seconds: remainingSeconds.value }),
)

function startLastCall() {
    gameMutations.REFERENDUM_startLastCall.actSelf({ date: new Date() })
}

// The engine counts the votes itself ( multipliers, coalitions, the grant of the priscii ) : its
// figures stand
const tally = computed(
    () => (gameState.isEngine && engine.referendumTally) || tallyVotes(props.referendum),
)

// Nothing is highlighted until an uninterrupted last call settles the outcome
const winningSide = computed(() => (outcomeReached.value ? getWinningSide(props.referendum) : null))

/**
 * Priscii subreferendum
 *
 * Priscii cast ballots into a subreferendum of their own, whose winning side
 * then grants a fixed number of votes to the main tally ( none on a tie ). The
 * block only appears once at least one ballot has been cast, since there is no
 * subreferendum to speak of otherwise. The grant is already folded into the
 * main tally by tallyVotes, so this only spells out where those votes came from.
 */

const subTally = computed(
    () => (gameState.isEngine && engine.referendumBallots) || tallySubReferendum(props.referendum),
)
const subWinner = computed(() => winnerOfSubReferendum(subTally.value))

/**
 * Methuselah votes
 *
 * Every player gets a row, whether they brought votes or not, so the table
 * reads as the standing of the whole table rather than as a growing list.
 */

const methuselahVoteRows = computed(() =>
    gameState.competingPlayers.map(player => ({
        player,
        votes: getPlayerVotes(props.referendum, player),
        isSelf: player == players.selfPlayer,
    })),
)

function changePlayerVotes(player: Player, side: VoteSide, amount: number) {
    gameMutations.REFERENDUM_changePlayerVotes.actSelf({ player, side, amount })
}

/**
 * Cast every ready vampire of yours on the same side
 *
 * Casting a side a vampire already stands on would retract it, so those are
 * left alone : the outcome is always that all of them end up on this side.
 * The engine casts them itself, as many as it lets you : its decision says how
 * many votes it is, and none when it isn't your turn to vote.
 */

// The votes each button casts, in parentheses on it
const bulkVotes = computed((): VoteCount => {
    if (gameState.isEngine) {
        const votes = engine.pending?.votes
        return {
            [VoteSide.InFavour]: votes?.favor ?? 0,
            [VoteSide.Against]: votes?.against ?? 0,
        }
    }
    const total = (players.selfPlayer?.vampiresReady ?? [])
        .filter(vampire => !isBallotVampire(vampire))
        .reduce((sum, vampire) => sum + getCastVote(props.referendum, vampire).amount, 0)
    return { [VoteSide.InFavour]: total, [VoteSide.Against]: total }
})

// The ballots each button casts with them : a priscus brings ballots, and a vote of none
const bulkBallots = computed((): VoteCount => {
    const votes = gameState.isEngine ? engine.pending?.votes : null
    return {
        [VoteSide.InFavour]: votes?.ballots_favor ?? 0,
        [VoteSide.Against]: votes?.ballots_against ?? 0,
    }
})

function nothingToCast(side: VoteSide): boolean {
    return bulkVotes.value[side] == 0 && bulkBallots.value[side] == 0
}

function allText(side: VoteSide): string {
    const votes = bulkVotes.value[side]
    const count = bulkBallots.value[side]
    const inFavour = side == VoteSide.InFavour
    if (count > 0) {
        return t(inFavour ? 'referendum.allInFavourBallots' : 'referendum.allAgainstBallots', {
            votes,
            count,
        })
    }
    return t(inFavour ? 'referendum.allInFavour' : 'referendum.allAgainst', { votes })
}

const allInFavourText = computed(() => allText(VoteSide.InFavour))
const allAgainstText = computed(() => allText(VoteSide.Against))

function castAllVotes(side: VoteSide) {
    if (gameState.isEngine) {
        engineVoteAll(side == VoteSide.InFavour)
        return
    }
    for (const vampire of players.selfPlayer?.vampiresReady ?? []) {
        const castVote =
            isBallotVampire(vampire) ?
                getCastBallot(props.referendum, vampire)
            :   getCastVote(props.referendum, vampire)

        if (castVote.side != side) {
            gameMutations.REFERENDUM_castVote.actSelf({ vampire, side })
        }
    }
}
</script>

<style lang="scss">
$referendum-tab-width: 128px;
$referendum-tab-height: 22px;

.central-panel.referendum-infos {
    // The central box is short, so this panel stays deliberately dense
    font-size: 13px;
    padding: 0.5rem 0.75rem;
    position: relative;

    &.shift-top {
        margin-top: 10px;
    }

    // Pops out of the panel's top edge, in the space above the box. Its bottom
    // edge is the panel's padding edge, so it sits right over the top border,
    // which it hides because both share the same opaque surface.
    .referendum-title {
        @include ui-title;
        font-size: 18px;
        position: absolute;
        bottom: 100%;
        // 1px : the panel's border sits between its border box and padding box
        left: calc(50% + 1px - #{$referendum-tab-width} / 2);
        box-sizing: border-box;
        width: $referendum-tab-width;
        height: $referendum-tab-height;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--ui-panel-bg);
        border: solid 1px var(--ui-border);
        white-space: nowrap;
    }

    .referendum-body {
        align-self: stretch;
        display: flex;
        gap: 1rem;
    }

    /**
     * Methuselah votes
     */

    .methuselah-votes {
        // Content-sized and stable : the tally takes whatever is left, so
        // nothing in this panel reflows as its state changes
        flex: 0 0 auto;
        display: grid;
        // Fixed vote columns so a count growing to two digits doesn't widen
        // the table, and so plain numbers line up under the headers
        grid-template-columns: auto 70px 70px;
        align-items: center;
        gap: 1px 0.4rem;
    }

    // Plain case : uppercased, this heading widened the whole table
    .methuselah-votes-title {
        font-size: 12px;
    }

    .methuselah-votes-header {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        text-align: center;
    }

    .methuselah-votes-player {
        justify-self: start;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .methuselah-votes-cell {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.2rem;
        font-weight: bold;
        font-variant-numeric: tabular-nums;
    }

    /**
     * Tally and controls
     */

    // Ruled off from the table : the tally on top, its controls underneath
    .referendum-summary {
        flex: 1 1 auto;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 0.4rem;
        padding-left: 1rem;
        border-left: solid 1px var(--ui-divider);
    }

    .referendum-tally,
    .referendum-bulk-votes {
        display: flex;
        justify-content: center;
        gap: 0.5rem;
    }

    // Shares the tally's flex rule, so the buttons are centered over the counters
    .bulk-votes-side {
        flex: 1 1 0;
        display: flex;
        justify-content: center;

        .game-button.small {
            font-size: calc(0.8rem - 1px);
        }
    }

    .tally-side {
        // The headline of the whole panel : both sides share the space the
        // table left over, and take as much of it as they can
        flex: 1 1 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 2px 4px;
        border: solid 2px transparent;

        .tally-amount {
            font-size: 48px;
            font-weight: bold;
            line-height: 1.05;
            font-variant-numeric: tabular-nums;
        }

        .tally-label {
            font-size: 12px;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }

        &.in-favour .tally-amount {
            color: var(--ui-in-favour);
        }

        &.against .tally-amount {
            color: var(--ui-against);
        }

        // The side that carried an uninterrupted last call
        &.is-winner {
            border-color: light-dark($shadow-grey, $violet);
            background: light-dark(rgba($ghost-white, 0.9), $dusk-grey-5);
        }
    }

    /**
     * Priscii subreferendum
     */

    // The whole subreferendum on a single dense line : label, then both counts
    .subreferendum {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 2px 4px;
        border: solid 1px light-dark($royal-purple, $dusk-grey-7);
    }

    .subreferendum-title {
        font-size: 11px;
        font-weight: bold;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--ui-accent-text);
    }

    .subreferendum-side {
        font-size: 12px;
        font-weight: bold;
        font-variant-numeric: tabular-nums;
        padding: 0 3px;
        border: solid 1px transparent;

        &.in-favour {
            color: var(--ui-in-favour);
        }

        &.against {
            color: var(--ui-against);
        }

        // The side that carried the subreferendum, and so granted its votes
        &.is-winner {
            border-color: var(--ui-accent-text);
        }
    }

    // The votes the winning side earns, tacked onto the end of the line
    .subreferendum-grant {
        font-size: 11px;
        font-weight: bold;
        color: var(--ui-accent-text);
    }

    // Both controls share one width, at the right edge of the panel
    .referendum-controls {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;

        > * {
            width: 100px;
        }
    }

    // The one time-critical thing on the panel, hence the size and the colour
    .last-call-countdown {
        // Content-sized : sitting between the two fixed control slots, its own
        // width changes nothing around it
        width: auto;
        font-size: 17px;
        font-weight: bold;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        text-align: center;
        color: var(--ui-danger-text);
        animation: ReferendumLastCallAppear 0.3s ease-out;
    }
}

@keyframes ReferendumLastCallAppear {
    0% {
        opacity: 0;
        transform: scale(0.8);
    }
    100% {
        opacity: 1;
        transform: scale(1);
    }
}
</style>
