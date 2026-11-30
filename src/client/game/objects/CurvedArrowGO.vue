<template>
    <Line
        v-for="(dash, index) in dashes"
        :key="index"
        :origin="0"
        :x1="dash.x1"
        :y1="dash.y1"
        :x2="dash.x2"
        :y2="dash.y2"
        :lineWidth="LINE_WIDTH"
        :strokeColor="color"
        :strokeAlpha="alpha"
    />

    <Triangle
        :origin="0"
        :x1="head.x1"
        :y1="head.y1"
        :x2="head.x2"
        :y2="head.y2"
        :x3="head.x3"
        :y3="head.y3"
        :fillColor="color"
        :fillAlpha="alpha"
    />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Line, onPreUpdate, Triangle } from 'phavuer'
import { Arrow } from '@/shared/types/state.ts'
import { Point2D } from '@/shared/types/model.ts'

// A hint arrow, softer than the target arrows ( ArrowGO ) : bent, dashed, with its
// dashes flowing towards the head.
const {
    arrow,
    color,
    alpha = 1,
} = defineProps<{
    arrow: Arrow
    color: number
    alpha?: number
}>()

const LINE_WIDTH = 3
const DASH = 8
const GAP = 6
const HEAD_LENGTH = 14
const HEAD_HALF_WIDTH = 8
// Distance of the control point from the middle of the straight line, by its length
const BEND = 0.25
// Dash flow, in pixels per second
const FLOW_SPEED = 30
const SAMPLES = 32

// Quadratic Bezier, bent upwards so it reads as a card tossed over to its spot
const curve = computed(() => {
    const { from, to } = arrow
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) || 1
    // Perpendicular unit vector, pointing up ( or left on a vertical line )
    let px = -dy / length
    let py = dx / length
    if (py > 0 || (py == 0 && px > 0)) {
        px = -px
        py = -py
    }
    const control = {
        x: (from.x + to.x) / 2 + px * length * BEND,
        y: (from.y + to.y) / 2 + py * length * BEND,
    }

    const points: Point2D[] = []
    for (let i = 0; i <= SAMPLES; i++) {
        const t = i / SAMPLES
        const a = (1 - t) * (1 - t)
        const b = 2 * (1 - t) * t
        const c = t * t
        points.push({
            x: a * from.x + b * control.x + c * to.x,
            y: a * from.y + b * control.y + c * to.y,
        })
    }

    // Arc length at each sample
    const lengths = [0]
    for (let i = 1; i < points.length; i++) {
        const previous = points[i - 1]
        lengths.push(
            lengths[i - 1] + Math.hypot(points[i].x - previous.x, points[i].y - previous.y),
        )
    }

    return { points, lengths, control, total: lengths[lengths.length - 1] }
})

// The point at a given arc length along the curve
function pointAt(distance: number): Point2D {
    const { points, lengths } = curve.value
    let i = 1
    while (i < lengths.length - 1 && lengths[i] < distance) {
        i++
    }
    const span = lengths[i] - lengths[i - 1] || 1
    const t = (distance - lengths[i - 1]) / span
    return {
        x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
        y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
    }
}

const flowOffset = ref(0)
onPreUpdate(time => {
    flowOffset.value = ((time / 1000) * FLOW_SPEED) % (DASH + GAP)
})

// Dashes up to the base of the head, shifted by the flow
const dashes = computed(() => {
    const end = Math.max(0, curve.value.total - HEAD_LENGTH)
    const result: { x1: number; y1: number; x2: number; y2: number }[] = []
    for (let start = flowOffset.value - (DASH + GAP); start < end; start += DASH + GAP) {
        const dashStart = Math.max(0, start)
        const dashEnd = Math.min(end, start + DASH)
        if (dashEnd <= dashStart) {
            continue
        }
        const p1 = pointAt(dashStart)
        const p2 = pointAt(dashEnd)
        result.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y })
    }
    return result
})

// Head along the curve tangent at its end ( from the control point to the tip )
const head = computed(() => {
    const { to } = arrow
    const { control } = curve.value
    const dx = to.x - control.x
    const dy = to.y - control.y
    const length = Math.hypot(dx, dy) || 1
    const ux = dx / length
    const uy = dy / length
    const baseX = to.x - ux * HEAD_LENGTH
    const baseY = to.y - uy * HEAD_LENGTH
    return {
        x1: to.x,
        y1: to.y,
        x2: baseX - uy * HEAD_HALF_WIDTH,
        y2: baseY + ux * HEAD_HALF_WIDTH,
        x3: baseX + uy * HEAD_HALF_WIDTH,
        y3: baseY - ux * HEAD_HALF_WIDTH,
    }
})
</script>
