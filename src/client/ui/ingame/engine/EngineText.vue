<template>
    <template
        v-for="(piece, i) in segments"
        :key="i"
    >
        <DisciplineIcon
            v-if="piece.use"
            class="engine-text-icon"
            :discipline="piece.use.discipline"
            :level="piece.use.level"
        />
        <!-- Not in a button, where a name is not a link to the card -->
        <span
            v-else-if="piece.krcgId && !plain"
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
import { cryptShortName } from '@/client/ui/ingame/rightColumn/log/logText.ts'
import DisciplineIcon from '@/client/ui/components/DisciplineIcon.vue'
import type { EngineTextSegment } from '@/client/engine/types.ts'
import { KrcgId } from '@/shared/types/gateway.ts'

// `plain` : the card names are not styled, nor open the card ( the text of a button ), and the text
// is made short to save room : the vampires go by their short name, as in the log, and the level
// told before a Discipline icon ( "at inferior [pur]" ) is left out, the icon tells it. `full` keeps
// the whole text ( the button's text shown whole while the pointer is on it )
const props = defineProps<{
    text?: string
    pieces?: EngineTextSegment[]
    plain?: boolean
    full?: boolean
}>()

// The level said in words, at the end of the text that comes before a Discipline icon
const LEVEL_BEFORE_ICON = / at (?:inferior|superior)\s*$/

function shortened(pieces: EngineTextSegment[]): EngineTextSegment[] {
    return pieces.map((piece, i) => {
        if (piece.isCrypt) {
            return { ...piece, text: cryptShortName(piece.text) }
        }
        if (pieces[i + 1]?.use && !piece.use && !piece.krcgId) {
            return { ...piece, text: piece.text.replace(LEVEL_BEFORE_ICON, ' ') }
        }
        return piece
    })
}

const segments = computed<EngineTextSegment[]>(() => {
    const pieces = props.pieces ?? cardSegments(props.text ?? '')
    return props.plain && !props.full ? shortened(pieces) : pieces
})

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

// Apart from the text, and from each other
.engine-text-icon {
    margin-left: 0.25em;
}
</style>
