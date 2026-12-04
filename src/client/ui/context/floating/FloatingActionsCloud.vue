<template>
    <EngineFloatingActionsCloud v-if="gameState.isEngine" />
    <FloatingActionsCloudStandard v-else />
</template>

<script setup lang="ts">
/**
 * The floating actions of the cards : the engine drives its own, a regular
 * game declares its actions through the game mutations.
 */
import { useGameStateStore } from '@/client/store/gameState.ts'
import FloatingActionsCloudStandard from '@/client/ui/context/floating/FloatingActionsCloudStandard.vue'
import EngineFloatingActionsCloud from '@/client/ui/ingame/engine/EngineFloatingActionsCloud.vue'

const gameState = useGameStateStore()
</script>
