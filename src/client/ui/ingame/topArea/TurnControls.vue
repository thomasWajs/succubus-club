<template>
    <div class="turn-controls">
        <div class="turn">
            <CommandButton
                v-if="controlsEnabled"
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
                v-if="controlsEnabled"
                :command="commands.AdvanceTurn"
            >
                &gt;
            </CommandButton>
        </div>

        <!-- An engine game has no timer : its undo, status and pass take the middle -->
        <div
            v-if="gameState.isEngine"
            class="engine-controls"
        >
            <template v-if="players.isPlayer">
                <CommandButton
                    class="is-danger undo-button"
                    :command="commands.Cancel"
                >
                    {{ t('commands.undo') }}
                </CommandButton>

                <EngineStatus />

                <CommandButton
                    class="pass-button"
                    :command="commands.EnginePass"
                    :title="engine.holding ? undefined : (passOption?.text ?? undefined)"
                    :style="{ fontSize: `${fittedFontSize(passLabel, 15, 18)}px` }"
                >
                    {{ passLabel }}
                </CommandButton>
            </template>
        </div>
        <div
            v-else
            class="timer"
        >
            <TimerDisplay />
        </div>

        <div class="phases">
            <CommandButton
                v-if="controlsEnabled"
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
                    :class="{ clickable: !gameState.isEngine }"
                    @click="!gameState.isEngine && gameMutations.goToTurnPhase.actSelf({ index })"
                >
                    {{ t(PHASE_SHORT_IDS[phase]) }}
                </span>
            </template>

            <CommandButton
                v-if="controlsEnabled"
                :command="commands.AdvanceTurnPhase"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { useGameStateStore } from '@/client/store/gameState.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineHeldPassOption, engineHeldPending } from '@/client/engine/heldPending.ts'
import { enginePassLabel } from '@/client/engine/labels.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { TurnPhase, TurnSequence } from '@/shared/const/model.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { fittedFontSize } from '@/client/i18n/fit.ts'
import { computed } from 'vue'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import CommandButton from '@/client/ui/ingame/CommandButton.vue'
import TimerDisplay from '@/client/ui/ingame/topArea/TimerDisplay.vue'
import EngineStatus from '@/client/ui/ingame/engine/EngineStatus.vue'
import { playerTagStyle } from '@/client/colors.ts'

const gameState = useGameStateStore()
const engine = useEngineStore()
const players = usePlayersStore()
const commands = useCommands()
// The decision just answered stays on the button for a moment : it does not blink between two.
// The button says "Pass" ( not blocking has its own button in the central box ), "End minion" when
// the pass ends the phase, or "Continue" when the game waits at the end of a bot's action
const passOption = computed(() => (gameState.isEngine ? engineHeldPassOption() : undefined))
const passLabel = computed(() =>
    engine.holding ?
        t('engine.continue')
    :   enginePassLabel(engineHeldPending(), gameState.turnPhase),
)

// Master and Minion share their first letter : each language gives its own short names
const PHASE_SHORT_IDS: Record<TurnPhase, I18NMessageId> = {
    [TurnPhase.Unlock]: 'turnControls.phaseShort.unlock',
    [TurnPhase.Master]: 'turnControls.phaseShort.master',
    [TurnPhase.Minion]: 'turnControls.phaseShort.minion',
    [TurnPhase.Influence]: 'turnControls.phaseShort.influence',
    [TurnPhase.Discard]: 'turnControls.phaseShort.discard',
}

// The name of the current phase, in the box of 70px : a long one gets a smaller font
const activePhaseName = computed(() => term('phase', gameState.turnPhase))

const controlsEnabled = computed(() => players.isPlayer && !gameState.isEngine)
</script>

<style lang="scss">
.turn-controls {
    color: var(--ui-panel-text);
    font-weight: bold;
    font-size: 14px;

    // The turn on the left, the phases on the right, the timer ( when there is one ) between them
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;

    // The player name gives room when the row is full ( it ends in an ellipsis )
    .turn {
        height: 35px;
        flex: 0 1 auto;
        min-width: 0;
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
            background: light-dark(transparent, $dusk-grey-3);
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

    .engine-controls {
        height: 35px;
        flex: 0 0 auto;
        display: flex;
        align-items: stretch;
        gap: 10px;

        .pass-button {
            @include engine-pass-button;
            width: 140px;
            font-size: 15px;
        }
    }

    .phases {
        height: 35px;
        flex: 0 0 auto;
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

            &.clickable {
                cursor: pointer;
            }

            &.clickable:hover {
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
