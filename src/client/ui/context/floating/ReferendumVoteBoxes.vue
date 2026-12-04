<template>
    <EngineReferendumVoteBoxes v-if="gameState.isEngine" />
    <ReferendumVoteBoxesStandard v-else />
</template>

<script setup lang="ts">
/**
 * The vote boxes of a referendum : the engine drives its own, a regular game
 * lets the players announce theirs through mutations.
 */
import { useGameStateStore } from '@/client/store/gameState.ts'
import ReferendumVoteBoxesStandard from '@/client/ui/context/floating/ReferendumVoteBoxesStandard.vue'
import EngineReferendumVoteBoxes from '@/client/ui/ingame/engine/EngineReferendumVoteBoxes.vue'

const gameState = useGameStateStore()
</script>
