import { computed } from 'vue'
import { Card } from '@/shared/model/Card.ts'
import { Colors } from '@/client/colors.ts'
import {
    CARD_GLOW_DISTANCE,
    CARD_GLOW_OFFERED_STRENGTH_FACTOR,
    CARD_GLOW_QUALITY,
} from '@/shared/const/game.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { engineCardGlowColor, engineIsCardOffered } from '@/client/engine/interaction.ts'

/**
 * The glow of a card : in a game with the rules engine it decides which cards glow and in which
 * color, in any other game the rules of the phase do ( regularGlow ). The cards the engine offers
 * have their own strength ( strengthFactor, to apply to the strength of the glow ). glowShape is
 * to bind to the glow's FX.
 *
 * The card is a getter, to follow a component whose card changes.
 */
export function useCardGlow(card: () => Card, regularGlow: () => boolean = () => false) {
    const gameState = useGameStateStore()
    const engineColor = computed(() => engineCardGlowColor(card()))

    const showGlow = computed(() =>
        gameState.isEngine ? engineColor.value !== null : regularGlow(),
    )
    const glowColor = computed(() => engineColor.value ?? Colors.CARD_GLOW.color)
    const isOffered = computed(() => gameState.isEngine && engineIsCardOffered(card()))
    const strengthFactor = computed(() => (isOffered.value ? CARD_GLOW_OFFERED_STRENGTH_FACTOR : 1))
    // Props of the glow's FX : the same shape for every glow
    const glowShape = { quality: CARD_GLOW_QUALITY, distance: CARD_GLOW_DISTANCE }

    return { showGlow, glowColor, strengthFactor, glowShape }
}
