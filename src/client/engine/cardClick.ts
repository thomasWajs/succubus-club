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

const CLICK_SLOP = 6

let pressed: Card | null = null
const listening = new WeakSet<Phaser.Scene>()

function release(up: Pointer) {
    const card = pressed
    pressed = null
    if (card && up.getDistance() < CLICK_SLOP) {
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
