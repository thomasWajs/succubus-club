<template>
    <template
        v-for="(chip, index) in chips"
        :key="`${chip.kind}${index}`"
    >
        <Circle
            :ref="el => registerChipCircle(index, el as typeof Circle | null)"
            :radius="CHIP_RADIUS"
            :fillColor="chipColor(chip).color"
            :fillAlpha="1"
            :lineWidth="COUNTER_OUTLINE_THICKNESS"
            :strokeColor="Colors.COUNTER_OUTLINE.color"
            :origin="0.5"
            :x="positions[index].x"
            :y="positions[index].y"
            :scale="scale"
            :rotation="rotation"
            @create="onChipCreate"
            @pointerover="onChipOver(index)"
            @pointerout="onChipOut"
        />
        <Text
            :ref="el => registerChipText(index, el as typeof Text | null)"
            :text="chip.n.toString()"
            :style="CHIP_TEXT_STYLE"
            :origin="0.5"
            :x="positions[index].x"
            :y="positions[index].y"
            :scale="scale"
            :rotation="rotation"
        />
    </template>

    <template v-if="hoveredChip">
        <Rectangle
            ref="tooltipRect"
            :originX="0.5"
            :originY="0.5"
            :x="hoveredChip.position.x"
            :y="hoveredChip.position.y"
            :width="hoveredChip.width"
            :height="MARKER_HEIGHT"
            :fillColor="Colors.MARKERS_FILL.color"
            :fillAlpha="Colors.MARKERS_FILL.alphaGL"
            :scale="scale"
            :rotation="rotation"
        />
        <Text
            ref="tooltipText"
            :originX="0.5"
            :originY="0.5"
            :x="hoveredChip.position.x"
            :y="hoveredChip.position.y"
            :text="hoveredChip.name"
            :style="MARKERS_TEXT_STYLE"
            :scale="scale"
            :rotation="rotation"
        />
    </template>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import Phaser, { GameObjects } from 'phaser'
import { Circle, Rectangle, refObj, Text } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import {
    CHIP_GAP,
    CHIP_RADIUS,
    CHIP_TEXT_STYLE,
    COUNTER_OUTLINE_THICKNESS,
    COUNTER_RADIUS,
    MARKER_HEIGHT,
    MARKER_PADDING,
    MARKER_WIDTH_PER_CHAR,
    MARKERS_TEXT_STYLE,
} from '@/shared/const/game.ts'
import { Card } from '@/shared/model/Card.ts'
import { Point2D } from '@/shared/types/model.ts'
import { rotateAroundPivot } from '@/shared/state/freeTableLayout.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineChip, EngineChipKind } from '@/client/engine/types.ts'

const {
    card,
    pivot,
    scale = 1,
    rotation = 0,
} = defineProps<{
    card: Card
    pivot: Point2D
    scale?: number
    rotation?: number
}>()

const emit = defineEmits<{
    pointerover: []
    pointerout: []
}>()

const engine = useEngineStore()
const chips = computed(() => engine.chips[card.oid] ?? [])

const CHIP_COLORS: Record<EngineChipKind, Phaser.Display.Color> = {
    hostage: Colors.HOSTAGE_CHIP_FILL,
    nightmare: Colors.NIGHTMARE_CHIP_FILL,
    torture: Colors.TORTURE_CHIP_FILL,
    effect: Colors.EFFECT_CHIP_FILL,
    vandal: Colors.VANDAL_CHIP_FILL,
}

function chipColor(chip: EngineChip) {
    return CHIP_COLORS[chip.kind]
}

function chipCenter(index: number): Point2D {
    const radius = (CHIP_RADIUS + COUNTER_OUTLINE_THICKNESS) * scale
    const step = 2 * radius + CHIP_GAP * scale
    const counterRow = 2 * (COUNTER_RADIUS + COUNTER_OUTLINE_THICKNESS) * scale
    const first = counterRow + CHIP_GAP * scale + radius
    return card.isLocked ?
            { x: card.x + first + step * index, y: card.y + radius }
        :   { x: card.x + radius, y: card.y + first + step * index }
}

const positions = computed(() =>
    chips.value.map((_, index) => rotateAroundPivot(chipCenter(index), pivot, rotation)),
)

const chipCircles = [] as (GameObjects.Arc | null)[]
const chipTexts = [] as (GameObjects.Text | null)[]
const tooltipRect = refObj<GameObjects.Rectangle>()
const tooltipText = refObj<GameObjects.Text>()

function registerChipCircle(index: number, circle: typeof Circle | null) {
    chipCircles[index] = circle?.object ?? null
}

function registerChipText(index: number, text: typeof Text | null) {
    chipTexts[index] = text?.object ?? null
}

function onChipCreate(circle: GameObjects.Arc) {
    circle.setInteractive()
}

const hoveredChipIndex = ref<number | null>(null)
const hoveredChip = computed(() => {
    const index = hoveredChipIndex.value
    const chip = index !== null ? chips.value[index] : undefined
    if (index === null || !chip) {
        return null
    }
    const width = MARKER_WIDTH_PER_CHAR * chip.name.length + MARKER_PADDING
    const radius = (CHIP_RADIUS + COUNTER_OUTLINE_THICKNESS) * scale
    const center = chipCenter(index)
    const position =
        card.isLocked ?
            { x: center.x, y: center.y + radius + (MARKER_HEIGHT / 2 + 2) * scale }
        :   { x: center.x + radius + (width / 2 + 2) * scale, y: center.y }
    return { name: chip.name, width, position: rotateAroundPivot(position, pivot, rotation) }
})

function onChipOver(index: number) {
    hoveredChipIndex.value = index
    emit('pointerover')
}

function onChipOut() {
    hoveredChipIndex.value = null
    emit('pointerout')
}

function bringToTop() {
    for (const gameObject of [...chipCircles, ...chipTexts, tooltipRect.value, tooltipText.value]) {
        gameObject?.parentContainer?.bringToTop(gameObject)
    }
}

defineExpose({
    bringToTop,
})
</script>
