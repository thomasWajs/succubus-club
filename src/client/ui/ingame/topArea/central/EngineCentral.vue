<template>
    <div class="central-box engine-central">
        <EngineHeader />
        <EngineStaging />
        <EngineChoices />

        <ActionInfos
            v-if="gameState.action && !gameState.referendum && !engine.inCombat"
            :action="gameState.action"
        />

        <EnginePlayed />
        <EngineLooked />

        <CentralPanel
            v-if="gameState.referendum && engine.terms.length > 0"
            class="engine-terms"
        >
            <div
                v-for="(line, i) in engine.terms"
                :key="i"
                class="engine-terms-line"
            >
                <EngineText :text="line" />
            </div>
            <div
                v-if="engine.referendumText"
                class="engine-terms-text"
            >
                {{ engine.referendumText }}
            </div>
        </CentralPanel>

        <ReferendumInfos
            v-if="gameState.referendum"
            :referendum="gameState.referendum"
        />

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
    </div>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import ActionInfos from '@/client/ui/ingame/topArea/central/ActionInfos.vue'
import ReferendumInfos from '@/client/ui/ingame/topArea/central/ReferendumInfos.vue'
import EngineHeader from '@/client/ui/ingame/topArea/central/EngineHeader.vue'
import EngineStaging from '@/client/ui/ingame/topArea/central/EngineStaging.vue'
import EngineChoices from '@/client/ui/ingame/topArea/central/EngineChoices.vue'
import EnginePlayed from '@/client/ui/ingame/topArea/central/EnginePlayed.vue'
import EngineLooked from '@/client/ui/ingame/topArea/central/EngineLooked.vue'
import EngineText from '@/client/ui/ingame/EngineText.vue'

const gameState = useGameStateStore()
const engine = useEngineStore()
const players = usePlayersStore()
</script>

<style lang="scss">
.central-box.engine-central {
    justify-content: flex-start;
    gap: 0.25rem;
    min-height: 0;
    overflow-y: auto;

    .engine-terms {
        gap: 2px;
        font-size: 13px;
        text-align: center;

        .engine-terms-text {
            font-size: 12px;
            color: var(--ui-panel-text-muted);
        }
    }

    .engine-result {
        gap: 4px;
    }
}
</style>
