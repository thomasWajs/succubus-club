<template>
    <div class="turn-controls">
        <div class="turn">
            <CommandButton
                v-if="players.isPlayer && manualControlsEnabled"
                :command="commands.BackTurn"
            >
                &lt;
            </CommandButton>

            <span class="turn-number">
                {{ t('turnControls.turn') }}<br />#{{ gameState.turnNumber }}
            </span>
            <span
                :style="playerTagStyle(gameState.activePlayer)"
                class="active-player inline-player-name"
            >
                {{ gameState.activePlayer?.shortName }}
            </span>

            <CommandButton
                v-if="players.isPlayer && manualControlsEnabled"
                :command="commands.AdvanceTurn"
            >
                &gt;
            </CommandButton>
        </div>

        <div class="timer">
            <TimerDisplay />
        </div>

        <div class="phases">
            <CommandButton
                v-if="players.isPlayer && manualControlsEnabled"
                :command="commands.BackTurnPhase"
            />

            <template
                v-for="(phase, index) of TurnSequence"
                :key="phase"
            >
                <span
                    v-if="phase == gameState.turnPhase"
                    class="phase-box active"
                    :style="{ fontSize: `${fittedFontSize(activePhaseName, 14, 9)}px` }"
                    >{{ activePhaseName }}</span
                >
                <span
                    v-else
                    class="phase-box"
                    @click="manualControlsEnabled && gameMutations.goToTurnPhase.actSelf({ index })"
                >
                    {{ t(PHASE_SHORT_IDS[phase]) }}
                </span>
            </template>

            <CommandButton
                v-if="players.isPlayer && manualControlsEnabled"
                :command="commands.AdvanceTurnPhase"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { TurnPhase, TurnSequence } from '@/shared/const/model.ts'
import type { MessageId } from '@/shared/i18n/message.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { fittedFontSize } from '@/client/i18n/fit.ts'
import { computed } from 'vue'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import CommandButton from '@/client/ui/ingame/CommandButton.vue'
import TimerDisplay from '@/client/ui/ingame/topArea/TimerDisplay.vue'
import { playerTagStyle } from '@/client/colors.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'

const gameState = useGameStateStore()
const players = usePlayersStore()
const commands = useCommands()
const { manualControlsEnabled } = useUIFeatures()

// The name of the current phase, in the box of 70px : a long one gets a smaller font
const activePhaseName = computed(() => term('phase', gameState.turnPhase))

// Master and Minion share their first letter : each language gives its own short names
const PHASE_SHORT_IDS: Record<TurnPhase, MessageId> = {
    [TurnPhase.Unlock]: 'turnControls.phaseShort.unlock',
    [TurnPhase.Master]: 'turnControls.phaseShort.master',
    [TurnPhase.Minion]: 'turnControls.phaseShort.minion',
    [TurnPhase.Influence]: 'turnControls.phaseShort.influence',
    [TurnPhase.Discard]: 'turnControls.phaseShort.discard',
}
</script>

<style lang="scss">
.turn-controls {
    color: var(--ui-panel-text);
    font-weight: bold;
    font-size: 14px;

    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    align-items: center;
    justify-items: center;

    .turn {
        height: 35px;
        // Same width as .game-mutations below : both blocks share their left and right edges
        width: $game-mutations-width;
        justify-self: left;
        @include flex-center;
        align-items: stretch;

        .turn-number {
            @include flex-center;
            // Same fill as the active phase box. Muted purple on the dark theme = the current state
            // ( turn, phase ), apart from the grey name cell and buttons
            background: var(--ui-current-bg);
            color: var(--ui-contrast-text);
            border: solid 1px var(--ui-border);
            padding: 0 5px;
            white-space: nowrap;
        }

        // Light : filled with the seat color ( inline background ). Dark : the name colored ( inline
        // color ), in a raised cell. Wide for longer names, still within the block width.
        .active-player {
            background: light-dark(transparent, $dusk-grey-5);
            display: block;
            text-align: center;
            line-height: 35px;
            width: 119px;
            max-width: 119px;
            padding: 0 5px;
            border: solid 1px var(--ui-border);
            border-left: none;
            border-right: none;
            box-sizing: border-box;
            font-weight: bold;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .game-button {
            height: 35px;
            padding: 0 5px;
            font-size: 18px;

            kbd {
                font-size: 16px;
            }
        }
    }

    .phases {
        height: 35px;
        justify-self: right;
        display: flex;
        align-items: stretch;

        .game-button {
            padding: 0 5px;
            width: 32px;
            height: 35px;
        }

        .phase-box {
            @include flex-center;
            width: 32px;
            height: 35px;
            border: solid 1px var(--ui-border);
            background: light-dark($silver-grey, $dusk-grey-3);
            color: var(--ui-label-text);
            box-sizing: border-box;

            &:not(.active) {
                cursor: pointer;
            }

            &:not(.active):hover {
                color: light-dark(black, $dusk-grey-9);
                background: light-dark($pearl-grey, $dusk-grey-5);
            }

            &.active {
                background: var(--ui-current-bg);
                border-bottom: solid 2px var(--ui-current-marker);
                color: var(--ui-contrast-text);
                width: 70px;
            }
        }
    }
}
</style>
