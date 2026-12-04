<template>
    <ReferendumVoteBox
        v-for="voteBox in voteBoxes"
        :key="voteBox.vampire.oid"
        :vampire="voteBox.vampire"
        :castVote="voteBox.castVote"
        :isSelfControlled="voteBox.isSelfControlled"
        :isBallot="voteBox.isBallot"
        @cast="castVote(voteBox.vampire, $event)"
    >
        <template #amount>
            <PropertyStepper
                :value="voteBox.castVote.amount"
                :label="voteBox.isBallot ? t('voteBox.ballots') : t('voteBox.votes')"
                @change="changeVotes(voteBox.vampire, $event)"
            />
        </template>

        <template #badge>
            {{
                t(voteBox.isBallot ? 'voteBox.badgeBallots' : 'voteBox.badgeVotes', {
                    count: voteBox.castVote.amount,
                })
            }}
        </template>
    </ReferendumVoteBox>
</template>

<script setup lang="ts">
/**
 * One vote box per ready vampire, for the duration of a referendum.
 *
 * Boxes are shown for every player's vampires, but only your own are
 * interactive : other players announce their own votes, so theirs are displayed
 * as a read-only state.
 *
 * Clicking the side one of your vampires already voted for retracts its vote.
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import {
    getCastBallot,
    getCastVote,
    isBallotVampire,
} from '@/shared/state/gameplay/referendumState.ts'
import { CastVote, VoteSide } from '@/shared/types/state.ts'
import { Vampire } from '@/shared/model/Card.ts'
import PropertyStepper from '@/client/ui/components/PropertyStepper.vue'
import ReferendumVoteBox from '@/client/ui/context/floating/ReferendumVoteBox.vue'

const gameState = useGameStateStore()
const players = usePlayersStore()

type VoteBoxData = {
    vampire: Vampire
    castVote: CastVote
    isSelfControlled: boolean
    isBallot: boolean
}

const voteBoxes = computed<VoteBoxData[]>(() => {
    const referendum = gameState.referendum
    if (!referendum) {
        return []
    }

    const boxes: VoteBoxData[] = []

    for (const player of gameState.competingPlayers) {
        for (const vampire of player.vampiresReady) {
            const isBallot = isBallotVampire(vampire)
            boxes.push({
                vampire,
                castVote:
                    isBallot ?
                        getCastBallot(referendum, vampire)
                    :   getCastVote(referendum, vampire),
                isSelfControlled: player == players.selfPlayer,
                isBallot,
            })
        }
    }

    return boxes
})

function castVote(vampire: Vampire, side: VoteSide) {
    gameMutations.REFERENDUM_castVote.actSelf({ vampire, side })
}

function changeVotes(vampire: Vampire, amount: number) {
    gameMutations.REFERENDUM_changeVotes.actSelf({ vampire, amount })
}
</script>
