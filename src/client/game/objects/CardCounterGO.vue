<template>
    <Circle
        ref="circle"
        :radius="COUNTER_RADIUS"
        :fillColor="fillColor"
        :fillAlpha="1"
        :lineWidth="COUNTER_OUTLINE_THICKNESS"
        :strokeColor="Colors.COUNTER_OUTLINE.color"
        :origin="0.5"
        :x="x"
        :y="y"
        :scale="scale"
        :rotation="rotation"
    />
    <Text
        ref="text"
        :text="value.toString()"
        :style="COUNTER_TEXT_STYLE"
        :origin="0.5"
        :x="x"
        :y="y"
        :scale="scale"
        :rotation="rotation"
    />
</template>

<script setup lang="ts">
import { GameObjects } from 'phaser'
import { Circle, refObj, Text } from 'phavuer'
import { Colors } from '@/client/colors.ts'
import {
    COUNTER_OUTLINE_THICKNESS,
    COUNTER_RADIUS,
    COUNTER_TEXT_STYLE,
} from '@/shared/const/game.ts'

// A counter on a card in play : a colored disc with its value
const { scale = 1, rotation = 0 } = defineProps<{
    x: number
    y: number
    value: number
    fillColor: number
    scale?: number
    rotation?: number
}>()

const circle = refObj<GameObjects.Arc>()
const text = refObj<GameObjects.Text>()

function bringToTop() {
    if (!circle.value) {
        return
    }
    const container = circle.value.parentContainer
    container.bringToTop(circle.value)
    if (text.value) container.bringToTop(text.value)
}

defineExpose({
    bringToTop,
})
</script>
