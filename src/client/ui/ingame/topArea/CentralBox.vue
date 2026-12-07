<template>
    <EngineCentral v-if="gameState.isEngine" />
    <div
        v-else
        class="central-box"
    >
        <!-- The Edge Hint -->
        <TheEdgeHint v-if="aidsEnabled && centralContent.theEdge" />

        <!-- Declaration hint -->
        <DeclarationHint />

        <!-- Secret Choice -->
        <SecretChoice
            v-if="gameBus.secretInterfaceShown"
            @close="gameBus.secretInterfaceShown = false"
        />

        <!-- Action Infos -->
        <ActionInfos
            v-if="gameState.action && !gameState.referendum"
            :action="gameState.action"
        />

        <!-- Referendum Infos -->
        <ReferendumInfos
            v-if="gameState.referendum"
            :referendum="gameState.referendum"
        />

        <!-- Combat Infos -->
        <!--
        <div v-if="gameState.combat">
            <strong>Combat</strong>

            Acting Minion : {{ gameState.combat?.acting?.minion?.name }} <br />
            Strength : {{ gameState.combat?.acting?.strength }} <br />

            Defending Minion : {{ gameState.combat?.defending?.minion?.name }}
            <br />
            Strength : {{ gameState.combat?.defending?.strength }} <br />
        </div>
        -->

        <!-- Timer Setup -->
        <TimerSetup v-if="centralContent.timer" />

        <!-- The timer at 0 : the players still in the game get their half VP -->
        <button
            v-if="centralContent.timeLimit"
            class="game-button next-turn"
            @click="gameMutations.timeLimit.actSelf({ reached: true })"
        >
            {{ t('gameControls.timeLimit') }}
        </button>

        <!-- Next Turn -->
        <NextTurn v-if="centralContent.nextTurn" />

        <!-- New Turn Notification -->
        <TurnNotification v-if="centralContent.turnNotification" />
    </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import { TurnPhase } from '@/shared/const/model.ts'
import { useTimer } from '@/shared/state/useTimer.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { t } from '@/client/i18n/index.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import TheEdgeHint from '@/client/ui/ingame/topArea/central/TheEdgeHint.vue'
import DeclarationHint from '@/client/ui/ingame/topArea/central/DeclarationHint.vue'
import SecretChoice from '@/client/ui/ingame/topArea/central/SecretChoice.vue'
import ActionInfos from '@/client/ui/ingame/topArea/central/ActionInfos.vue'
import ReferendumInfos from '@/client/ui/ingame/topArea/central/ReferendumInfos.vue'
import TimerSetup from '@/client/ui/ingame/topArea/central/TimerSetup.vue'
import NextTurn from '@/client/ui/ingame/topArea/central/NextTurn.vue'
import TurnNotification from '@/client/ui/ingame/topArea/central/TurnNotification.vue'
import EngineCentral from '@/client/ui/ingame/engine/EngineCentral.vue'

const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const players = usePlayersStore()
const multiplayer = useMultiplayerStore()
const timer = useTimer(gameState.gameId)

const { aidsEnabled, turnNotificationEnabled } = useUIFeatures()

/**
 * New turn notification
 *
 * When a new turn begins (turnNumber increases by 1), we briefly show an
 * eye-catching notification with the new active player. While it's visible it
 * takes over the central box, so timer-setup and TheEdgeHint are hidden.
 */

const TURN_NOTIFICATION_DURATION_LONG = 3500
const TURN_NOTIFICATION_DURATION_SHORT = 1000
const turnNotificationVisible = ref(false)
let turnNotificationTimeout: ReturnType<typeof setTimeout> | undefined

watch(
    () => gameState.turnNumber,
    (newTurn, oldTurn) => {
        // Only trigger when advancing to the next turn, not on rewind or resync jumps.
        if (!turnNotificationEnabled.value || (oldTurn && newTurn !== oldTurn + 1)) {
            return
        }

        const duration =
            gameState.isTrainBot ?
                TURN_NOTIFICATION_DURATION_SHORT
            :   TURN_NOTIFICATION_DURATION_LONG

        turnNotificationVisible.value = true
        clearTimeout(turnNotificationTimeout)
        turnNotificationTimeout = setTimeout(() => {
            turnNotificationVisible.value = false
        }, duration)
    },
    { immediate: true },
)

onUnmounted(() => clearTimeout(turnNotificationTimeout))

/**
 * What is displayed in the central box ?
 */

const centralContent = computed(() => ({
    turnNotification: turnNotificationVisible.value,
    timer:
        !turnNotificationVisible.value &&
        multiplayer.selfIsRoomWriter &&
        !timer.timerChosen.value &&
        gameState.timerStartTime === null,
    timeLimit:
        players.isPlayer &&
        timer.timerEnabled.value &&
        timer.isExpired.value &&
        !gameState.isTimeLimitReached,
    nextTurn: gameState.turnPhase == TurnPhase.Discard && players.selfIsActive,
    theEdge:
        !turnNotificationVisible.value &&
        gameState.turnPhase == TurnPhase.Unlock &&
        gameState.theEdgeController &&
        gameState.theEdgeController == gameState.activePlayer,
}))
</script>

<style lang="scss">
.central-box {
    @include flex-center;
    flex-grow: 1;
    flex-direction: column;
    gap: 0.5rem;
    position: relative;

    margin: $central-box-margin 0;
    padding: 0;
    // Its content stays in the top area, clipped at its bottom edge ( this margin and the top
    // area's padding below ) but free above ( the referendum's title pops out of its panel )
    clip-path: inset(-100vh 0 calc(-#{$central-box-margin} - #{$top-area-padding}) 0);
}
</style>
