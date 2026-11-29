<template>
    <span>
        <template
            v-for="(segment, index) in segments"
            :key="index"
        >
            <span
                v-if="segment.kind === 'text'"
                v-html="textHtml(segment.text)"
            />
            <span
                v-else
                class="card-ref"
                @mouseenter="showPreview(segment.krcgId, $event)"
                @mousemove="movePreview"
                @mouseleave="hidePreview"
            >
                {{ segment.name }}
            </span>
        </template>

        <!-- Next to the pointer, on its left : the rulings are in the right column -->
        <Teleport to="body">
            <img
                v-if="previewImage"
                class="card-ref-preview"
                :src="previewImage"
                :style="previewStyle"
            />
        </Teleport>
    </span>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCoreStore } from '@/client/store/core.ts'
import { cardImageTexture } from '@/client/game/composables/useCardTexture.ts'
import { DisciplineCode, DisciplineLevel } from '@/shared/const/model.ts'
import { disciplineIconImg } from '@/shared/disciplineIcons.ts'
import { isCryptId } from '@/shared/model/Card.ts'
import { gameResources } from '@/shared/registries.ts'
import { parseRulingText } from '@/shared/rulingText.ts'
import { KrcgId } from '@/shared/types/gateway.ts'
import { simpleEscapeHtml } from '@/shared/utils.ts'

const props = defineProps<{
    text: string
}>()

const core = useCoreStore()

const segments = computed(() => parseRulingText(props.text))

// Rulings use the card-text discipline codes ( [pot] inferior, [POT] superior ).
// Render those as icons ; escape the rest, since rulings come from external data.
function textHtml(text: string): string {
    return simpleEscapeHtml(text).replace(/\[([A-Za-z]{3})\]/g, (whole, code: string) => {
        const discipline = DisciplineCode[code.toLowerCase()]
        if (!discipline) {
            return whole
        }
        const level =
            code === code.toUpperCase() ? DisciplineLevel.SUPERIOR : DisciplineLevel.INFERIOR
        return disciplineIconImg(discipline, level)
    })
}

/**
 * Preview of the referenced card, following the pointer
 */

const PREVIEW_HEIGHT = 420
// Gap between the pointer and the card, and margin to the window edges
const PREVIEW_GAP = 16
const PREVIEW_MARGIN = 8

// The card and the pointer are apart : the image is not drawn again as the pointer moves
const previewKrcgId = ref<KrcgId | null>(null)
const pointer = ref({ x: 0, y: 0 })

function showPreview(krcgId: KrcgId, event: MouseEvent) {
    movePreview(event)
    previewKrcgId.value = krcgId
}

function movePreview(event: MouseEvent) {
    pointer.value = { x: event.clientX, y: event.clientY }
}

function hidePreview() {
    previewKrcgId.value = null
}

const previewImage = computed(() => {
    if (!previewKrcgId.value) {
        return null
    }
    const krcgId = previewKrcgId.value
    const resource = gameResources.cardbase[krcgId]
    if (!resource) {
        return null
    }
    const texture = cardImageTexture(resource.imageName, isCryptId(krcgId))
    return core.phaserGame.textures.getBase64(texture.textureName, texture.frameName)
})

const previewStyle = computed(() => {
    const maxTop = window.innerHeight - PREVIEW_HEIGHT - PREVIEW_MARGIN
    const top = Math.max(PREVIEW_MARGIN, Math.min(pointer.value.y - PREVIEW_HEIGHT / 2, maxTop))
    return {
        top: `${top}px`,
        left: `${pointer.value.x - PREVIEW_GAP}px`,
        height: `${PREVIEW_HEIGHT}px`,
    }
})
</script>

<style lang="scss" scoped>
// Stands out from the ruling text, as something to point at
.card-ref {
    font-weight: 600;
    color: var(--ui-accent-line);
    border-bottom: dotted 1px var(--ui-accent-line);
    cursor: help;
}

.card-ref-preview {
    position: fixed;
    // Its right edge is at `left`, set inline
    transform: translateX(-100%);
    width: auto;
    // The pointer is never over it : it would hide the reference
    pointer-events: none;
    z-index: 1003;
}
</style>
