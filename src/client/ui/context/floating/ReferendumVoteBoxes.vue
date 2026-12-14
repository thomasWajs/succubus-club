<template>
    <template v-if="gameState.isEngine">
        <EngineReferendumVoteBoxes />
        <EngineReferendumTerms />
    </template>
    <ReferendumVoteBoxesStandard v-else />
</template>

<script setup lang="ts">
/**
 * The vote boxes of a referendum : the engine drives its own ( and tells the terms chosen ), a
 * regular game lets the players announce theirs through mutations.
 */
import { useGameStateStore } from '@/client/store/gameState.ts'
import ReferendumVoteBoxesStandard from '@/client/ui/context/floating/ReferendumVoteBoxesStandard.vue'
import EngineReferendumVoteBoxes from '@/client/ui/ingame/engine/EngineReferendumVoteBoxes.vue'
import EngineReferendumTerms from '@/client/ui/ingame/engine/EngineReferendumTerms.vue'

const gameState = useGameStateStore()
</script>
