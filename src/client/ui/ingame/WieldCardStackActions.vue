<template>
    <div
        id="WieldCardStackActions"
        :style="actionsStyle"
    >
        <div class="actions-heading">
            <span>{{ t('wieldStack.cards', { count: shown }) }}</span>
            <span>
                {{ term('region', cardRegion.name) }}
                <template v-if="shown !== cardRegion.cards.length">
                    ({{ cardRegion.cards.length }})
                </template>
            </span>
        </div>

        <input
            v-if="players.isPlayer"
            v-model="gameBus.wieldCardStack.searchString"
            class="search-input"
            :placeholder="t('wieldStack.search')"
            @keydown.stop
        />

        <button
            v-if="engineSearchPass"
            class="game-button search-pass"
            :title="engineSearchPass.text ?? undefined"
            @click="enginePass"
        >
            {{ t('engine.pass') }}
        </button>

        <button
            v-if="engineSearchPass && engine.pending?.undo"
            class="game-button is-danger search-cancel"
            @click="engineCancel"
        >
            {{ t('common.cancel') }}
        </button>

        <button
            v-if="players.isPlayer && !gameState.isEngine"
            class="game-button shuffle-button"
            @click="shuffleCardRegion(cardRegion)"
        >
            {{
                shuffleSelection.length ?
                    t('contextMenu.shuffleSelection', { count: shuffleSelection.length })
                :   t('contextMenu.shuffle', { region: term('region', cardRegion.name) })
            }}
        </button>

        <div
            v-if="canGiveControl"
            class="mode-toggle"
        >
            <button
                class="game-button"
                :class="{ 'is-muted': mode != 'reveal', 'is-highlighted': mode == 'reveal' }"
                @click="mode = 'reveal'"
            >
                {{ t('wieldStack.reveal') }}
            </button>
            <button
                class="game-button"
                :class="{ 'is-muted': mode != 'control', 'is-highlighted': mode == 'control' }"
                @click="mode = 'control'"
            >
                {{ t('wieldStack.control') }}
            </button>
        </div>

        <div v-if="canGiveControl && mode == 'control'">
            <template v-if="isOwner">{{ t('wieldStack.giveControlTo') }}</template>
            <template v-else>{{ t('wieldStack.releaseControl') }}</template>
            <br />

            <div class="reveal-grid">
                <template
                    v-for="player in controlTargets"
                    :key="player.oid"
                >
                    <ControlButton
                        :player="player"
                        :cardRegion="cardRegion"
                    />
                </template>
            </div>
        </div>

        <div v-else-if="players.isPlayer && !gameState.isEngine">
            {{
                t('wieldStack.revealTo', {
                    what:
                        gameBus.selectedCards.length > 0 ?
                            t('wieldStack.selectedCards', { count: gameBus.selectedCards.length })
                        :   term('region', cardRegion.name),
                })
            }}
            <br />

            <div class="reveal-grid">
                <RevelationButton
                    :viewer="ALL_PLAYERS"
                    :cardRegion="cardRegion"
                />

                <RevelationButton
                    v-if="players.selfPlayer"
                    :viewer="players.selfPlayer"
                    :cardRegion="cardRegion"
                />

                <template
                    v-for="i in gameState.orderedPlayers.length - 1"
                    :key="i"
                >
                    <RevelationButton
                        :viewer="players.getNthNeighbour(i)"
                        :cardRegion="cardRegion"
                    />
                </template>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ALL_PLAYERS } from '@/shared/types/state.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import RevelationButton from '@/client/ui/ingame/RevelationButton.vue'
import ControlButton from '@/client/ui/ingame/ControlButton.vue'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { computed, CSSProperties, ref } from 'vue'
import { AnyCardRegion } from '@/shared/types/model.ts'
import { shuffleCardRegion } from '@/client/state/gameMutations.ts'
import { getShuffleSelection } from '@/client/utils.ts'
import { engineSearchedRegions } from '@/client/engine/interaction.ts'
import { engineGetPassOption, enginePass, engineUndoStep } from '@/client/engine/session.ts'
import { useEngineStore } from '@/client/store/engine.ts'

const { cardRegion } = defineProps<{
    cardRegion: AnyCardRegion
    actionsStyle: CSSProperties
    // How many cards the row shows : the zone's, less what a filter leaves out
    shown: number
}>()

const gameState = useGameStateStore()
const players = usePlayersStore()
const gameBus = useGameBusStore()
const engine = useEngineStore()

const mode = ref<'reveal' | 'control'>('reveal')

const shuffleSelection = computed(() => getShuffleSelection(cardRegion))

const isOwner = computed(() => cardRegion.owner?.oid == players.selfPlayer?.oid)

// Only the SCS enforces ownership, so handing over a stack makes sense there only.
// The owner gives control, the holder can only hand it back.
const canGiveControl = computed(
    () =>
        gameState.isStrictGame &&
        !!players.selfPlayer &&
        (isOwner.value || cardRegion.delegate?.oid == players.selfPlayer.oid),
)

const controlTargets = computed(() => {
    const owner = cardRegion.owner
    if (!owner) {
        return []
    }
    // A delegate only sees themself, to release the control
    if (!isOwner.value) {
        return cardRegion.delegate ? [cardRegion.delegate] : []
    }
    return Array.from({ length: gameState.orderedPlayers.length - 1 }, (_, i) =>
        players.getNthNeighbour(i + 1),
    ).filter(player => player.oid != owner.oid)
})

/** Engine **/

const engineSearchPass = computed(() =>
    engineSearchedRegions.value.some(region => region.oid == cardRegion.oid) ?
        engineGetPassOption()
    :   undefined,
)

// Undo the step that led to the search, and close the stack
function engineCancel() {
    engineUndoStep()
    gameBus.wieldCardStack.show = false
    gameBus.wieldCardStack.cardRegion = null
    gameBus.wieldCardStack.searchString = ''
}
</script>

<style scoped lang="scss">
#WieldCardStackActions {
    @include wield-actions-panel;
}

.actions-heading {
    display: flex;
    justify-content: space-between;
    font-size: 18px;
    font-weight: bold;
    color: light-dark($ash-grey, $dusk-grey-9);
}

.search-input {
    box-sizing: border-box;
    margin: 10px 0;
    padding: 5px 3px;
    font-size: 16px;
    @include ui-input;
}

.shuffle-button,
.search-pass,
.search-cancel {
    margin: 5px 0;
}

.search-pass {
    @include engine-pass-button;
}

.mode-toggle {
    display: grid;
    grid-template-columns: 50% 50%;
    margin: 5px 0;
}

.reveal-grid {
    display: grid;
    grid-template-columns: 50% 50%;

    .game-button {
        overflow: hidden;
    }
}
</style>
