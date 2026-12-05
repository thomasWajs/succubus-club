<template>
    <template
        v-for="(piece, i) in segments"
        :key="i"
    >
        <span
            v-if="piece.krcgId"
            class="engine-card-name"
            :class="piece.isCrypt ? 'cryptCard' : 'libraryCard'"
            @mouseenter="hover(piece.krcgId)"
            @mouseleave="hoverEngineCard(null)"
            @click.stop="pin(piece.krcgId)"
        >
            {{ piece.text }}
        </span>
        <template v-else>{{ piece.text }}</template>
    </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { cardSegments, cardWithId } from '@/client/engine/cardNames.ts'
import { hoverEngineCard, pinEngineCard } from '@/client/engine/cardCloseUp.ts'
import type { EngineTextSegment } from '@/client/engine/types.ts'
import { KrcgId } from '@/shared/types/gateway.ts'

const props = defineProps<{ text?: string; pieces?: EngineTextSegment[] }>()

const segments = computed<EngineTextSegment[]>(() => props.pieces ?? cardSegments(props.text ?? ''))

function hover(krcgId: KrcgId) {
    hoverEngineCard(cardWithId(krcgId), true)
}

function pin(krcgId: KrcgId) {
    pinEngineCard(cardWithId(krcgId))
}
</script>

<style lang="scss" scoped>
.engine-card-name {
    cursor: pointer;
    font-weight: bold;

    &:hover {
        text-decoration: underline;
    }

    &.cryptCard {
        color: var(--ui-crypt-card);
    }

    &.libraryCard {
        color: var(--ui-library-card);
    }
}
</style>
