import { computed } from 'vue'
import { WORLD_WIDTH } from '@/shared/const/game.ts'
import { WorldAlignment } from '@/client/gateway/db.ts'
import { display } from '@/client/game/display.ts'
import { useUIFeatures } from '@/client/game/composables/useUIFeatures.ts'

/**
 * Where the top left corner of the table ( the world ) is on the screen, in screen pixels : what an
 * HTML block laid over the table adds to its position in the world, scaled by `display.scale`.
 * Follows the alignment the user chose, as the camera does.
 */
export function useWorldOrigin() {
    const { worldAlignment } = useUIFeatures()

    return computed(() => {
        if (worldAlignment.value == WorldAlignment.TopRight) {
            return {
                x: display.actualWidth - (WORLD_WIDTH + display.horizontalPadding) * display.scale,
                y: 0,
            }
        }
        return { x: display.horizontalSpaceAvailable / 2, y: display.verticalSpaceAvailable / 2 }
    })
}
