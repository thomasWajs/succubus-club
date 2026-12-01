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
                :disabled="!history.nextCancellableMutation"
            >
                {{ t('commands.undo') }}
            </CommandButton>

            <PopupMenu :label="t('gameControls.display')">
                <div
                    v-if="!gameState.isFreeTable"
                    class="scale-controls"
                >
                    <span
                        class="scale-label"
                        :style="{ fontSize: `${cardScaleLabelFontSize}px` }"
                    >
                        {{ t('gameControls.cardScale') }}
                    </span>
                    <div class="scale-buttons">
                        <CommandButton :command="commands.DecreaseScale"> - </CommandButton>
                        <span class="scale-text">{{
                            `${Math.round(((players.selfPlayer?.scale ?? 0) * 100) / 10) * 10}%`
                        }}</span>
                        <CommandButton :command="commands.IncreaseScale"> + </CommandButton>
                    </div>
                </div>
                <CommandButton
                    v-if="!gameState.isFreeTable"
                    :command="commands.FocusMode"
                    class="align-center"
                >
                    {{ t('commands.focusMode') }}
                </CommandButton>
                <button
                    v-if="gameState.isFreeTable"
                    class="game-button align-center"
                    @click="resetFreeTableCamera"
                >
                    {{ t('gameControls.resetCamera') }}
                </button>
                <button
                    class="game-button align-center"
                    @click="resetLayout"
                >
                    {{ t('gameControls.resetLayout') }}
                </button>
            </PopupMenu>

            <PopupMenu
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
            </PopupMenu>
        </div>

        <!-- Right-anchored controls, aligned under the phases block -->
        <div class="right-controls">
            <CommandButton
                v-if="players.isPlayer"
                class="unlock-all-button"
                :command="commands.UnlockAll"
            >
                {{ t('commands.unlockAll') }}
            </CommandButton>

            <!-- Cards with an effect -->
            <div
                class="cards-during-current-phase"
                :class="{
                    'has-effect': gameState.cardsDuringCurrentPhase.length > 0,
                    'is-hidden': !glowInPlayEnabled,
                }"
                :style="{ fontSize: `${cardsWithEffectFontPercent}%` }"
                @click="pingCardsDuringCurrentPhase"
            >
                {{ cardsWithEffectText }}
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { fittedFontSize } from '@/client/i18n/fit.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { resetLayout } from '@/client/game/display.ts'
import { resetFreeTableCamera } from '@/client/game/camera.ts'
import { useCommands } from '@/client/game/composables/useCommands.ts'
import CommandButton from '@/client/ui/ingame/CommandButton.vue'
import PopupMenu from '@/client/ui/components/PopupMenu.vue'
import { useHistoryStore } from '@/client/store/history.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'
import { rollRandomResult } from '@/client/state/gameMutations.ts'
import { gameMutations } from '@/shared/state/gameMutations.ts'

const gameState = useGameStateStore()
const gameBus = useGameBusStore()
const players = usePlayersStore()
const history = useHistoryStore()
const commands = useCommands()

const { glowInPlayEnabled } = useUIFeatures()

const gameMenu = ref<InstanceType<typeof PopupMenu> | null>(null)

/**
 * The cards indicator shares its row with Unlock All, so the longer the button label, the less
 * room is left : the indicator keeps its size up to 23 characters when the label is as short as
 * the English one ( 10 ), and gives back a little more than one character per extra character
 * of the label
 */
const UNLOCK_ALL_REFERENCE_CHARS = 10
const CARDS_WITH_EFFECT_REFERENCE_CHARS = 23

const cardsWithEffectText = computed(() =>
    t('gameControls.cardsWithEffect', { count: gameState.cardsDuringCurrentPhase.length }),
)

const cardsWithEffectFontPercent = computed(() => {
    const unlockAllChars = players.isPlayer ? t('commands.unlockAll').length : 0
    const extraChars = Math.max(0, unlockAllChars - UNLOCK_ALL_REFERENCE_CHARS)
    const maxChars = CARDS_WITH_EFFECT_REFERENCE_CHARS - extraChars * 1.25
    return fittedFontSize(cardsWithEffectText.value, 100, maxChars)
})

// The scale label shrinks with its length, but never below a readable size : what is still too
// long for its room wraps on a second line ( see .scale-label )
const SCALE_LABEL_MIN_FONT_SIZE = 10

const cardScaleLabelFontSize = computed(() =>
    Math.max(SCALE_LABEL_MIN_FONT_SIZE, fittedFontSize(t('gameControls.cardScale'), 12, 19)),
)

function openSecretInterface() {
    gameMenu.value?.close()
    gameBus.secretInterfaceShown = true
}

function callReferendum() {
    gameMenu.value?.close()
    gameMutations.REFERENDUM_call.actSelf({})
}

/**
 * Cards during current phase
 */

function pingCardsDuringCurrentPhase() {
    for (const card of gameState.cardsDuringCurrentPhase) {
        // We ping directly through the game bus, and not through a gameMutation
        // because we don't want to spam other players.
        gameBus.pingCard(card.oid)
    }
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
    // Keep the contents right-anchored inside the fixed width. A no-op while the
    // flex:1 Unlock All button fills the row, but for spectators ( button hidden
    // via v-if ) it pushes the lone cards indicator to the right edge.
    justify-content: flex-end;
    // Match the fixed width of .phases (2 nav buttons + 5 phase boxes) so the
    // group's left edge lines up with the left edge of the phases block above.
    width: $right-controls-width;

    .unlock-all-button {
        // Grow to fill the space left of the cards indicator, so the button's
        // left edge aligns with .phases while staying adjacent to the cards.
        flex: 1;
        white-space: nowrap;
    }
}

.cards-during-current-phase {
    display: flex;
    align-items: center;
    background-color: light-dark($pale-grey, $dusk-grey-3);
    border: solid 1px var(--ui-subtle-border);
    color: var(--ui-panel-text-muted);
    padding: 0 5px;
    // The text is fitted to the room, never wrapped : a second line makes the whole row taller
    white-space: nowrap;

    &.has-effect {
        background-color: darken(desaturate(rgba(180, 90, 40, 0.8), 15%), 5%);
        border-color: $mist-grey;
        color: var(--ui-panel-text);
        transition: background-color 0.4s linear;
        cursor: pointer;
    }

    // Keeps its footprint so Unlock All has the same width in every mode.
    &.is-hidden {
        visibility: hidden;
        pointer-events: none;
    }
}

.game-mutations {
    display: flex;
    width: $game-mutations-width;
    justify-content: space-between;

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

    .scale-controls {
        // background-color: $purple-grey;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 2px 5px;
        color: white;
        font-size: 12px;
        font-weight: 600;
        width: 240px;

        // Content-sized, so the label gets everything else
        .scale-buttons {
            display: flex;
            align-items: center;
            gap: 8px;

            // Fixed width : the +/- buttons stay compact in every language
            .game-button {
                justify-content: center;
                min-width: 28px;

                padding: 3px 0;
                border: 1px solid var(--ui-control-border);
                background: var(--ui-control-bg);
                color: white;
                cursor: pointer;

                &:hover {
                    filter: brightness(1.25);
                }
            }
        }
    }
}
</style>
