<template>
    <template
        v-for="(marker, index) in markers"
        :key="`${marker}${index}`"
    >
        <Rectangle
            :ref="el => registerRectangle(index, el as typeof Rectangle | null)"
            :originX="0.5"
            :originY="0.5"
            :x="positions[index].x"
            :y="positions[index].y"
            :width="MARKER_WIDTH_PER_CHAR * marker.length + MARKER_PADDING"
            :height="MARKER_HEIGHT"
            :fillColor="Colors.MARKERS_FILL.color"
            :fillAlpha="Colors.MARKERS_FILL.alphaGL"
            :scale="scale"
            :rotation="rotation"
        />
        <Text
            :ref="el => registerText(index, el as typeof Text | null)"
            :originX="0.5"
            :originY="0.5"
            :x="positions[index].x"
            :y="positions[index].y"
            :text="markerLabel(marker)"
            :style="MARKERS_TEXT_STYLE"
            :scale="scale"
            :rotation="rotation"
        />
    </template>
</template>

<script setup lang="ts">
import { markerLabel } from '@/client/i18n/terms.ts'
import { computed } from 'vue'
import { GameObjects } from 'phaser'
import { Rectangle, Text } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import {
    MARKER_HEIGHT,
    MARKER_MARGIN_TOP,
    MARKER_PADDING,
    MARKER_WIDTH_PER_CHAR,
    MARKERS_CARD_GAP,
    MARKERS_TEXT_STYLE,
} from '@/shared/const/game.ts'
import { Point2D } from '@/shared/types/model.ts'
import { rotateAroundPivot } from '@/shared/state/freeTableLayout.ts'

// The markers of a card in play, in a column under its bottom edge. ( x, y ) is the middle of
// that edge, before the rotation around the pivot ( the card center ).
const {
    markers,
    x,
    y,
    pivot,
    scale = 1,
    rotation = 0,
} = defineProps<{
    markers: string[]
    x: number
    y: number
    pivot: Point2D
    scale?: number
    rotation?: number
}>()

const positions = computed(() =>
    markers.map((_, index) =>
        rotateAroundPivot(
            { x, y: y + (MARKER_HEIGHT + MARKER_MARGIN_TOP) * index + MARKERS_CARD_GAP },
            pivot,
            rotation,
        ),
    ),
)

const rectangles = [] as (GameObjects.Rectangle | null)[]
const texts = [] as (GameObjects.Text | null)[]

function registerRectangle(index: number, rectangle: typeof Rectangle | null) {
    rectangles[index] = rectangle?.object ?? null
}
function registerText(index: number, text: typeof Text | null) {
    texts[index] = text?.object ?? null
}

function bringToTop() {
    for (const gameObject of [...rectangles, ...texts]) {
        gameObject?.parentContainer?.bringToTop(gameObject)
    }
}

defineExpose({
    bringToTop,
})
</script>
