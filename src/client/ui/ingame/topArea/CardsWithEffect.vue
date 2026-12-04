<template>
    <div
        class="cards-with-effect"
        :class="{ 'has-effect': cards.length > 0 }"
        @mouseenter="isHovered = true"
        @mouseleave="isHovered = false"
        @click="pingCards"
    >
        <Icon name="card-effect" />
        <span class="count">{{ cards.length }}</span>

        <div
            v-if="isHovered"
            class="game-tooltip cards-with-effect-tooltip"
        >
            <div>
                {{
                    t('gameControls.cardsWithEffect', {
                        count: cards.length,
                        phase: msg(PHASE_IDS[gameState.turnPhase]),
                    })
                }}
            </div>

            <template v-if="cards.length > 0">
                <div class="card-rows">
                    <template
                        v-for="row of rows.slice(0, MAX_ROWS)"
                        :key="`${row.player.oid} ${row.cardName}`"
                    >
                        <span
                            class="inline-player-name"
                            :style="playerTagStyle(row.player)"
                        >
                            {{ row.player.shortName }}
                        </span>
                        <span>{{
                            row.count > 1 ? `${row.cardName} ×${row.count}` : row.cardName
                        }}</span>
                    </template>
                    <span v-if="rows.length > MAX_ROWS">+{{ rows.length - MAX_ROWS }}</span>
                </div>

                <div class="hint">
                    {{ t('gameControls.pingCardsWithEffect', { count: cards.length }) }}
                </div>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { playerTagStyle } from '@/client/colors.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import Icon from '@/client/ui/components/Icon.vue'
import { TurnPhase } from '@/shared/const/model.ts'
import { type I18NMessageId, msg } from '@/shared/i18n/message.ts'
import { Player } from '@/shared/model/Player.ts'

interface CardRow {
    player: Player
    cardName: string
    count: number
}

// The top area clips what overflows : the rows that fit in it
const MAX_ROWS = 6

// With their article, to be used in a sentence
const PHASE_IDS: Record<TurnPhase, I18NMessageId> = {
    [TurnPhase.Unlock]: 'turnControls.phaseInSentence.unlock',
    [TurnPhase.Master]: 'turnControls.phaseInSentence.master',
    [TurnPhase.Minion]: 'turnControls.phaseInSentence.minion',
    [TurnPhase.Influence]: 'turnControls.phaseInSentence.influence',
    [TurnPhase.Discard]: 'turnControls.phaseInSentence.discard',
}

const gameState = useGameStateStore()
const gameBus = useGameBusStore()

const isHovered = ref(false)

const cards = computed(() => gameState.cardsDuringCurrentPhase)

// By controller, in turn order from the active player. Copies of a card share one row.
const rows = computed(() => {
    const players = gameState.orderedPlayers
    const activeIndex = Math.max(
        0,
        players.findIndex(player => player.oid === gameState.activePlayer?.oid),
    )
    return [...players.slice(activeIndex), ...players.slice(0, activeIndex)].flatMap(playerRows)
})

function playerRows(player: Player): CardRow[] {
    const counts = new Map<string, number>()
    for (const card of cards.value) {
        if (card.controllerOid === player.oid) {
            counts.set(card.displayName, (counts.get(card.displayName) ?? 0) + 1)
        }
    }
    return [...counts].map(([cardName, count]) => ({ player, cardName, count }))
}

function pingCards() {
    for (const card of cards.value) {
        // We ping directly through the game bus, and not through a gameMutation
        // because we don't want to spam other players.
        gameBus.pingCard(card.oid)
    }
}
</script>

<style lang="scss">
.cards-with-effect {
    // For the tooltip
    position: relative;
    box-sizing: border-box;
    // Room for two digits
    width: 46px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background-color: light-dark($pale-grey, $dusk-grey-3);
    border: solid 1px var(--ui-subtle-border);
    color: var(--ui-panel-text-muted);

    .count {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    &.has-effect {
        background-color: darken(desaturate(rgba(180, 90, 40, 0.8), 15%), 5%);
        border-color: $mist-grey;
        color: var(--ui-panel-text);
        transition: background-color 0.4s linear;
        cursor: pointer;
    }

    .cards-with-effect-tooltip {
        top: 100%;
        right: 0;
        // Above the central box
        z-index: 11;
        margin-top: 4px;
        font-size: 13px;
    }

    .card-rows {
        display: grid;
        grid-template-columns: auto 1fr;
        align-items: baseline;
        justify-items: start;
        gap: 2px 8px;
        margin: 4px 0;
    }

    .hint {
        color: var(--ui-text-on-dark-muted);
        font-size: 12px;
    }
}
</style>
