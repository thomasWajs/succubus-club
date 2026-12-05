<template>
    <ReferendumVoteBox
        v-for="voteBox in voteBoxes"
        :key="voteBox.vampire.oid"
        :vampire="voteBox.vampire"
        :castVote="voteBox.castVote"
        :isSelfControlled="voteBox.isSelfControlled"
        :isBallot="voteBox.isBallot"
        :disabledSides="voteBox.disabledSides"
        @cast="castVote(voteBox, $event)"
    >
        <!-- The engine fixes the amount : no stepper, just what it offers or recorded -->
        <template #amount>
            {{ voteBox.amountText }}
        </template>

        <template #badge>
            {{ voteBox.amountText }}
        </template>
    </ReferendumVoteBox>
</template>

<script setup lang="ts">
/**
 * The vote boxes of a referendum run by the engine.
 *
 * Only the vampires the engine offers a vote to, or that already voted, get a
 * box. The sides the engine offers are clickable, each one answering the
 * matching engine option, and the amount is the engine's, never edited here.
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { isBallotVampire } from '@/shared/state/gameplay/referendumState.ts'
import { CastVote, VoteSide } from '@/shared/types/state.ts'
import { Vampire } from '@/shared/model/Card.ts'
import { engineChooseOption, engineOptionCards } from '@/client/engine/session.ts'
import type { OptionView } from '@/client/engine/api.ts'
import ReferendumVoteBox from '@/client/ui/context/floating/ReferendumVoteBox.vue'

const gameState = useGameStateStore()
const engine = useEngineStore()

type OfferedSides = Partial<Record<VoteSide, OptionView>>

type VoteBoxData = {
    vampire: Vampire
    castVote: CastVote
    isSelfControlled: boolean
    isBallot: boolean
    amountText: string
    disabledSides: VoteSide[]
    offered?: OfferedSides
}

// The vote options the engine currently offers, by vampire and side
const engineVotes = computed(() => {
    const offered = new Map<string, OfferedSides>()
    for (const option of engine.pending?.options ?? []) {
        const vampire = option.kind == 'cast_votes' ? engineOptionCards(option)[0] : undefined
        if (vampire) {
            const sides = offered.get(vampire.oid) ?? {}
            sides[option.favor ? VoteSide.InFavour : VoteSide.Against] = option
            offered.set(vampire.oid, sides)
        }
    }
    return offered
})

function getAmountText(isBallot: boolean, votes: number): string {
    if (isBallot) {
        return votes > 0 ?
                t('voteBox.votesAndBallot', { count: votes })
            :   t('voteBox.badgeBallots', { count: 1 })
    } else {
        return t('voteBox.badgeVotes', { count: votes })
    }
}

const voteBoxes = computed<VoteBoxData[]>(() => {
    const referendum = gameState.referendum
    if (!referendum) {
        return []
    }

    const boxes: VoteBoxData[] = []

    for (const player of gameState.competingPlayers) {
        for (const vampire of player.vampiresReady) {
            const offered = engineVotes.value.get(vampire.oid)
            const cast = referendum.votes[vampire.oid]
            if (!offered && !cast) {
                continue
            }

            const amount = Object.values(offered ?? {})[0]?.amount ?? 0
            const castVote = cast ?? { side: null, amount }
            const isBallot = isBallotVampire(vampire)
            boxes.push({
                vampire,
                castVote,
                // The engine decides who may vote, not the player's seat
                isSelfControlled: !!offered,
                isBallot,
                amountText: getAmountText(isBallot, castVote.amount),
                disabledSides: [VoteSide.InFavour, VoteSide.Against].filter(
                    side => !offered?.[side],
                ),
                offered,
            })
        }
    }

    return boxes
})

function castVote(voteBox: VoteBoxData, side: VoteSide) {
    const option = voteBox.offered?.[side]
    if (option) {
        engineChooseOption(option.index)
    }
}
</script>
