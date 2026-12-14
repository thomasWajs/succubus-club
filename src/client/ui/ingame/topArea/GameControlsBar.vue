<template>
    <div class="game-controls">
        <!-- Permanent Mutations -->
        <div
            v-if="players.isPlayer"
            class="game-mutations"
        >
            <CommandButton
                class="is-danger cancel-button"
                :command="commands.Cancel"
            >
                {{ t('commands.undo') }}
            </CommandButton>

            <!-- Manual table tools : the engine handles all of them itself -->
            <PopupMenu
                v-if="!gameState.isEngine"
                ref="gameMenu"
                :label="t('gameControls.game')"
            >
                <button
                    class="game-button"
                    :disabled="!!gameState.referendum"
                    @click="callReferendum"
                >
                    {{ t('gameControls.callReferendum') }}
                </button>
                <CommandButton :command="commands.DiscardAtRandom">
                    {{ t('commands.discardAtRandom') }}
                </CommandButton>
                <CommandButton :command="commands.ClearDeclaredTargets">
                    {{ t('commands.clearTargets') }}
                </CommandButton>
                <button
                    class="game-button"
                    @click="rollRandomResult('coin')"
                >
                    {{ t('gameControls.flipCoin') }}
                </button>
                <button
                    class="game-button"
                    @click="rollRandomResult('d6')"
                >
                    {{ t('gameControls.rollD6') }}
                </button>
                <button
                    class="game-button"
                    @click="openSecretInterface"
                >
                    {{ t('gameControls.secretChoice') }}
                </button>
                <button
                    class="game-button"
                    :disabled="!players.selfPlayer || players.selfPlayer.isOusted"
                    @click="withdraw"
                >
                    {{ t('gameControls.withdraw') }}
                </button>
                <button
                    class="game-button"
                    :disabled="gameState.isTimeLimitReached || gameState.isEngine"
                    @click="reachTimeLimit"
                >
                    {{ t('gameControls.timeLimit') }}
                </button>
            </PopupMenu>
        </div>

        <!-- Engine games : what is asked of the player, and the figures that matter for it -->
        <EngineHeader v-if="gameState.isEngine" />

        <!-- Right-anchored controls -->
        <div class="right-controls">
            <template v-if="players.isPlayer">
                <CommandButton
                    v-if="gameState.isEngine"
                    class="unlock-all-button"
                    :command="commands.EnginePass"
                    :title="passOption?.text ?? undefined"
                >
                    {{ engine.pending?.decline ? t('engine.declineBlock') : t('engine.pass') }}
                </CommandButton>
                <template v-else>
                    <CommandButton
                        class="unlock-all-button"
                        :command="commands.UnlockAll"
                    >
                        {{ t('commands.unlockAll') }}
                    </CommandButton>

                    <CardsWithEffect v-if="glowInPlayEnabled" />
                </template>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import CommandButton from '@/client/ui/ingame/CommandButton.vue'
import PopupMenu from '@/client/ui/components/PopupMenu.vue'
import CardsWithEffect from '@/client/ui/ingame/topArea/CardsWithEffect.vue'
import EngineHeader from '@/client/ui/ingame/engine/EngineHeader.vue'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { rollRandomResult } from '@/client/state/gameMutations.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineGetPassOption } from '@/client/engine/session.ts'

const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const players = usePlayersStore()
const commands = useCommands()
const engine = useEngineStore()
const passOption = computed(() => (gameState.isEngine ? engineGetPassOption() : undefined))

const { glowInPlayEnabled } = useUIFeatures()

const gameMenu = ref<InstanceType<typeof PopupMenu> | null>(null)

function openSecretInterface() {
    gameMenu.value?.close()
    gameBus.secretInterfaceShown = true
}

function callReferendum() {
    gameMenu.value?.close()
    gameMutations.REFERENDUM_call.actSelf({})
}

function withdraw() {
    gameMenu.value?.close()
    if (players.selfPlayer) {
        gameMutations.withdraw.actSelf({ player: players.selfPlayer, withdraws: true })
    }
}

function reachTimeLimit() {
    gameMenu.value?.close()
    gameMutations.timeLimit.actSelf({ reached: true })
}
</script>

<style lang="scss">
.game-controls {
    display: flex;
    justify-content: space-between;
    padding-top: 5px;
}

.right-controls {
    display: flex;
    align-items: stretch;
    gap: 5px;
    // Anchor the group to the right so it stays in place even when
    // .game-mutations is hidden (non-player view).
    margin-left: auto;

    .unlock-all-button {
        // Fits the label of every language
        width: 125px;
        padding-left: 2px;
        padding-right: 2px;
    }
}

// Every block of this bar is as wide as its content : hiding a control leaves no hole
.game-mutations {
    display: flex;
    gap: 5px;

    .popup-menu-trigger,
    .cancel-button {
        height: 100%;
    }

    .game-button {
        font-size: 12px;
    }

    .game-button:has(kbd):has(img) {
        padding: 0 5px;
        display: flex;
        align-items: center;
        gap: 0.5rem;

        img {
            height: 22px;
            width: auto;
        }
    }

    .popup-menu-panel .game-button {
        width: 100%;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 15px;
    }
}
</style>
