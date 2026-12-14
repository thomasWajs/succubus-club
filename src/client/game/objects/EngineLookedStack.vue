<template>
    <EngineLookedActions
        v-if="engine.looked"
        :looked="engine.looked"
        :actionsStyle="actionsStyle"
        @close="close"
    />

    <CardScrollWindow
        :count="cards.length"
        @close="close"
    >
        <template #default="{ onWheel }">
            <Image
                v-for="(card, index) in cards"
                :key="index + card.krcgId"
                :origin="0"
                :x="wieldCardX(index)"
                :y="WIELD_CARD_Y"
                :texture="card.texture.textureName"
                :frame="card.texture.frameName"
                :scale="scale"
                @create="makeInteractive"
                @pointerover="hoverEngineCard(cardWithId(card.krcgId), true)"
                @pointerout="hoverEngineCard(null)"
                @pointerdown="pinEngineCard(cardWithId(card.krcgId))"
                @wheel="onWheel"
            />
        </template>
    </CardScrollWindow>
</template>

<script setup lang="ts">
/**
 * The cards the engine told the user they looked at ( the top of a library, a hand ), in the window
 * the library searched is in. They are not cards of the table, only ids : the window shows their
 * images, the hover and the click put them in the close-up when the table knows them.
 */
import { computed } from 'vue'
import { GameObjects } from 'phaser'
import { Image } from 'phavuer'
import { WIELD_CARD_Y } from '@/shared/const/game.ts'
import { gameResources } from '@/shared/registries.ts'
import { isCryptId } from '@/shared/model/Card.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { Texture } from '@/client/resources/textures.ts'
import { cardImageTexture, type CardTexture } from '@/client/game/composables/useCardTexture.ts'
import { useWieldLayout, wieldCardX } from '@/client/game/composables/useWieldLayout.ts'
import { getCardScale } from '@/client/game/utils.ts'
import { RegionCategory } from '@/client/game/types.ts'
import { cardWithId } from '@/client/engine/cardNames.ts'
import { hoverEngineCard, pinEngineCard } from '@/client/engine/cardCloseUp.ts'
import CardScrollWindow from '@/client/game/objects/CardScrollWindow.vue'
import EngineLookedActions from '@/client/ui/ingame/EngineLookedActions.vue'

const engine = useEngineStore()
const gameBus = useGameBusStore()
const { actionsStyle } = useWieldLayout()

const scale = getCardScale(RegionCategory.WieldCardStack)

interface LookedCard {
    krcgId: string
    texture: CardTexture
}

const cards = computed<LookedCard[]>(() =>
    (engine.looked?.cards ?? []).map(id => {
        const krcgId = String(id)
        const resource = gameResources.cardbase[krcgId]
        return {
            krcgId,
            // A card the cardbase does not know is shown as its back
            texture:
                resource ?
                    cardImageTexture(resource.imageName, isCryptId(id))
                :   {
                        textureName:
                            isCryptId(id) ? Texture.CardbackCrypt : Texture.CardbackLibrary,
                    },
        }
    }),
)

function makeInteractive(image: GameObjects.Image) {
    image.setInteractive({ useHandCursor: true })
}

function close() {
    gameBus.wieldCardStack.show = false
    engine.looked = null
}
</script>
