import { computed } from 'vue'
import { Card } from '@/shared/model/Card.ts'
import { Colors } from '@/client/colors.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { engineCardGlowColor } from '@/client/engine/interaction.ts'

/**
 * The glow of a card : in a game with the rules engine it decides which cards glow and in which
 * color, in any other game the rules of the phase do ( regularGlow ).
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

    return { showGlow, glowColor }
}
