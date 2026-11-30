<template>
    <Line
        v-for="(segment, index) in segments"
        :key="index"
        :origin="0"
        :x1="segment.x1"
        :y1="segment.y1"
        :x2="segment.x2"
        :y2="segment.y2"
        :lineWidth="lineWidth"
        :strokeColor="color"
    />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Line } from 'phavuer'
import { Point2D } from '@/shared/types/model.ts'

// Phaser has no dashed stroke : the outline is drawn as a series of short lines
const {
    x,
    y,
    width,
    height,
    color,
    lineWidth = 2,
    dash = 6,
    gap = 4,
} = defineProps<{
    x: number
    y: number
    width: number
    height: number
    color: number
    lineWidth?: number
    dash?: number
    gap?: number
}>()

type Segment = { x1: number; y1: number; x2: number; y2: number }

const segments = computed(() => {
    const corners: Point2D[] = [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
    ]

    const result: Segment[] = []
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % corners.length]
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        if (length == 0) {
            return
        }
        const ux = (to.x - from.x) / length
        const uy = (to.y - from.y) / length
        for (let start = 0; start < length; start += dash + gap) {
            const end = Math.min(start + dash, length)
            result.push({
                x1: from.x + ux * start,
                y1: from.y + uy * start,
                x2: from.x + ux * end,
                y2: from.y + uy * end,
            })
        }
    })
    return result
})
</script>
