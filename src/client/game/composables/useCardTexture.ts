import { computed } from 'vue'
import { Card } from '@/shared/model/Card.ts'
import { selfCanSee, selfCanSeeOrPeek } from '@/client/state/self.ts'
import {
    getAtlasForCard,
    isTextureLoaded,
    loadTexture,
    Texture,
} from '@/client/resources/textures.ts'
import { getTabletopScene } from '@/client/game/camera.ts'

export interface CardTexture {
    textureName: string
    frameName?: string
}

// The texture of a card image, loaded on demand : the loading back while it is not there yet
export function cardImageTexture(imageName: string, isCrypt: boolean): CardTexture {
    // Load only if not loaded
    if (!isTextureLoaded(imageName)) {
        loadTexture(getTabletopScene(), imageName)
        return {
            textureName: isCrypt ? Texture.CardbackCryptLoading : Texture.CardbackLibraryLoading,
        }
    }

    const atlasName = getAtlasForCard(imageName)
    if (atlasName) {
        return {
            textureName: atlasName,
            frameName: imageName,
        }
    } else {
        return {
            textureName: imageName,
        }
    }
}

export function useCardTexture(card: Card) {
    const backTexture = {
        textureName: card.isCrypt ? Texture.CardbackCrypt : Texture.CardbackLibrary,
        frameName: undefined,
    }

    const texture = computed(() => {
        if (!card.resource) {
            return backTexture
        }
        return cardImageTexture(card.resource.imageName, card.isCrypt)
    })

    const displayedTexture = computed(() => {
        return selfCanSee(card) ? texture.value : backTexture
    })

    const peekTexture = computed(() => {
        return selfCanSeeOrPeek(card) ? texture.value : backTexture
    })

    return { texture, backTexture, displayedTexture, peekTexture }
}
