<template>
    <DecisionBox
        v-if="shown"
        class="engine-referendum-terms"
        :anchor="anchor"
        :color="color"
        still
    >
        <div
            v-for="(line, i) in engine.terms"
            :key="i"
            class="engine-referendum-terms-line"
        >
            <EngineText :text="line" />
        </div>
    </DecisionBox>
</template>

<script setup lang="ts">
/**
 * What the referendum is about, told to everyone while it is voted on : the card, and the terms
 * its caller chose. It is shown from the minion who calls it ( else from its card ), framed like
 * the choices of a decision but in a color of its own, and still : it waits on nothing.
 */
import { computed } from 'vue'
import { colorCss, Colors } from '@/client/colors.ts'
import { display } from '@/client/game/display.ts'
import { getPositionning } from '@/client/ui/context/floating/floatingActionsLayout.ts'
import DecisionBox, { type DecisionAnchor } from '@/client/ui/context/floating/DecisionBox.vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { engineChoosingTerms } from '@/client/engine/interaction.ts'
import { TOP_AREA_HEIGHT } from '@/shared/const/game.ts'

const engine = useEngineStore()
const gameState = useGameStateStore()

// While the user chooses them, the choice itself is what is shown
const shown = computed(
    () => !!gameState.referendum && engine.terms.length > 0 && !engineChoosingTerms.value,
)

// Not the glow of what can be acted on : this only tells
const color = computed(() => colorCss(Colors.SEPARATOR.color))

const anchor = computed((): DecisionAnchor => {
    const card = engine.referendumSource ? gameState.cards[engine.referendumSource] : undefined
    const place = card && getPositionning(card)
    if (place) {
        return { x: place.x, top: place.cardTop, bottom: place.cardBottom }
    }
    // Not on the table : under the top area
    const y = TOP_AREA_HEIGHT * display.scale
    return { x: display.actualWidth / 2, top: y, bottom: y }
})
</script>

<style lang="scss">
.engine-referendum-terms {
    font-size: 13px;
    text-align: center;
}
</style>
