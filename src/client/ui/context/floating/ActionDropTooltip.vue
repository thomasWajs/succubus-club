<template>
    <div
        v-if="content"
        class="action-drop-tooltip"
        :style="style"
    >
        <I18nT
            keypath="actionDropTooltip.text"
            scope="global"
            tag="span"
        >
            <template #verb>{{ content.verb }}</template>
            <template #card
                ><strong>{{ content.cardName }}</strong></template
            >
            <template #minion
                ><strong>{{ content.minionName }}</strong></template
            >
        </I18nT>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { I18nT } from 'vue-i18n'
import { cardActionVerb } from '@/client/i18n/gameTerms.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { LibraryCard } from '@/shared/model/Card.ts'
import { getCardRectangle, getScreenPoint, getScreenScale } from '@/client/game/utils.ts'

const gameBus = useGameBusStore()

const content = computed(() => {
    const minion = gameBus.dropMinionCandidate
    const card = gameBus.dragOver?.card
    if (!minion || !(card instanceof LibraryCard) || !card.type) {
        return null
    }
    return {
        // Action cards have a dedicated verb ; modifiers and reactions, which
        // are just played onto the minion, fall back to a generic "Plays".
        verb: cardActionVerb(card),
        cardName: card.displayName,
        minionName: minion.displayName,
    }
})

// Anchored just below the highlighted minion, centered on it.
const style = computed(() => {
    const minion = gameBus.dropMinionCandidate
    const worldPoint = minion && gameBus.cardsInGame[minion.oid]?.getWorldPosition()
    if (!minion || !worldPoint) {
        return { display: 'none' }
    }
    const { x, y } = getScreenPoint(worldPoint.x, worldPoint.y)
    const rect = getCardRectangle(minion)
    const scale = getScreenScale()
    return {
        left: `${x}px`,
        top: `${y + (rect.height * scale) / 2 + 10}px`,
        transform: `scale(${scale}) translateX(-50%)`,
    }
})
</script>

<style lang="scss">
@use '../../../styles/base' as *;

.action-drop-tooltip {
    @extend .game-tooltip;

    transform-origin: top left;
    z-index: 1049;
}
</style>
