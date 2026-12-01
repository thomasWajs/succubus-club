import { computed } from 'vue'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { GameType } from '@/shared/types/state.ts'

export function useEngineMode() {
    const gameState = useGameStateStore()
    return { isEngine: computed(() => gameState.gameType == GameType.Engine) }
}

export function isEngineGame(): boolean {
    return useGameStateStore().gameType == GameType.Engine
}
