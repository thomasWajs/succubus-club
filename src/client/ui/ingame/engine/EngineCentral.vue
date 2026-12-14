<template>
    <!-- The engine cannot go on, or is waiting for the connection back : first in the box -->
    <CentralPanel
        v-if="engine.failure || engine.rejoining"
        class="engine-failure"
    >
        {{ engine.failure ? translate(engine.failure) : t('engine.state.rejoining') }}

        <!-- A game paused for its idle time is taken back, not lost -->
        <button
            v-if="engine.paused"
            class="game-button small"
            @click="resumePausedEngineGame()"
        >
            {{ t('engine.state.resume') }}
        </button>
    </CentralPanel>

    <template v-else>
        <EngineCancel />

        <template v-if="engineChoicesPlace == 'box'">
            <EngineFigures />

            <EngineChoices />
        </template>

        <!-- Action Infos -->
        <ActionInfos
            v-if="gameState.action && !gameState.referendum && !engine.inCombat"
            :action="gameState.action"
        />

        <!-- Referendum Infos -->
        <ReferendumInfos
            v-if="gameState.referendum && !engineChoosingTerms"
            :referendum="gameState.referendum"
        />

        <EngineCombat />

        <CentralPanel
            v-if="engine.result"
            class="engine-result"
            :title="t('engine.gameOver')"
        >
            <div
                v-for="player in players.orderedPlayers"
                :key="player.oid"
            >
                {{
                    t('engine.playerPoints', { player: player.name, points: player.victoryPoints })
                }}
            </div>
        </CentralPanel>
    </template>

    <!-- What the engine tells in reply to a move : by the pointer -->
    <EngineCursorNotice />
</template>

<script setup lang="ts">
/**
 * All of the central box of a game run by the engine ( CentralBox hands it the box ) :
 * - when the game cannot go on, or waits for the connection back : that panel alone, no decision
 *   shows any more
 * - else a card being played that the user can cancel, first
 * - then the decision : the action, the referendum and the combat under way ( each holds the
 *   choices ), or the figures and choices in their own panels when none of them is there
 *   ( engineChoicesPlace )
 * - the result of the game
 * - what the engine tells in reply to a move, which is not in the box but by the pointer
 */
import { t, translate } from '@/client/i18n/index.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { engineChoicesPlace, engineChoosingTerms } from '@/client/engine/interaction.ts'
import { resumePausedEngineGame } from '@/client/engine/setup.ts'
import ActionInfos from '@/client/ui/ingame/topArea/central/ActionInfos.vue'
import ReferendumInfos from '@/client/ui/ingame/topArea/central/ReferendumInfos.vue'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import EngineCancel from '@/client/ui/ingame/engine/EngineCancel.vue'
import EngineChoices from '@/client/ui/ingame/engine/EngineChoices.vue'
import EngineCombat from '@/client/ui/ingame/engine/EngineCombat.vue'
import EngineCursorNotice from '@/client/ui/ingame/engine/EngineCursorNotice.vue'
import EngineFigures from '@/client/ui/ingame/engine/EngineFigures.vue'

const gameState = useGameStateStore()
const engine = useEngineStore()
const players = usePlayersStore()
</script>

<style lang="scss">
.central-panel.engine-result {
    gap: 4px;
}

.central-panel.engine-failure {
    gap: 6px;
    align-items: center;
    font-weight: bold;
    text-align: center;
    border-left: solid 4px var(--ui-danger-text);
}
</style>
