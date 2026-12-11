import Phaser from 'phaser'
import { Card } from '@/shared/model/Card.ts'
import {
    engineCancelStaging,
    engineCardClick,
    engineClaims,
    engineStaging,
} from '@/client/engine/interaction.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import Pointer = Phaser.Input.Pointer

let pressed: Card | null = null
let pressedScene: Phaser.Scene | null = null
const listening = new WeakSet<Phaser.Scene>()

// A press that moved far enough to start a drag is a drag, not a click
function release(up: Pointer) {
    const card = pressed
    const scene = pressedScene
    pressed = null
    pressedScene = null
    if (card && scene && up.getDistance() < scene.input.dragDistanceThreshold) {
        engineCardClick(card)
    }
}

function pressCard(scene: Phaser.Scene, card: Card) {
    if (!listening.has(scene)) {
        listening.add(scene)
        scene.input.on(Phaser.Input.Events.POINTER_UP, release)
        scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, release)
    }
    pressed = card
    pressedScene = scene
}

// Returns true if the engine took over the click
export function engineOnPointerDown(pointer: Pointer, card: Card, scene: Phaser.Scene): boolean {
    const gameBus = useGameBusStore()

    if (pointer.rightButtonDown() && engineStaging.value) {
        engineCancelStaging()
        return true
    }
    if (pointer.leftButtonDown()) {
        pressCard(scene, card)
        if (engineClaims(card)) {
            gameBus.setCloseUpCard(card, { pinned: true })
            return true
        }
    }
    return false
}
