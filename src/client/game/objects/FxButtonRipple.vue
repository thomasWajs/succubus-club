<template>
    <Rectangle
        v-if="!done"
        :origin="0.5"
        :x="x"
        :y="y"
        :width="width"
        :height="height"
        :rotation="rotation"
        :lineWidth="RIPPLE_LINE_WIDTH"
        :strokeColor="color"
        @create="onCreate"
    />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Rectangle, useScene } from 'phavuer'
import { GameObjects } from 'phaser'

// An outline growing and fading out from a button, a few times : draws the eye to a
// button that just appeared. Plays once, on mount.
const {
    width,
    height,
    scale = 1,
} = defineProps<{
    x: number
    y: number
    width: number
    height: number
    scale?: number
    rotation?: number
    color: number
}>()

const RIPPLE_LINE_WIDTH = 2
const RIPPLE_GROWTH = 0.5 // Extra size at the end of a ripple, by the button size
const RIPPLE_DURATION = 700
const RIPPLE_COUNT = 2

const emit = defineEmits<{
    (e: 'complete'): void
}>()

const scene = useScene()
const done = ref(false)

function onCreate(ripple: GameObjects.Rectangle) {
    scene.tweens.add({
        targets: ripple,
        scaleX: { from: scale, to: scale * (1 + (RIPPLE_GROWTH * height) / width) },
        scaleY: { from: scale, to: scale * (1 + RIPPLE_GROWTH) },
        alpha: { from: 1, to: 0 },
        duration: RIPPLE_DURATION,
        repeat: RIPPLE_COUNT - 1,
        ease: 'Quad.out',
        persist: false,
        onComplete: () => {
            done.value = true
            emit('complete')
        },
    })
}
</script>
