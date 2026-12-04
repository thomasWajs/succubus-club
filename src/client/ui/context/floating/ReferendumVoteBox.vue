<template>
    <div
        v-if="style"
        class="referendum-vote-box"
        :class="{
            'is-read-only': !isSelfControlled,
            'is-ballot': isBallot,
            'voted-in-favour': !isSelfControlled && castVote.side == VoteSide.InFavour,
            'voted-against': !isSelfControlled && castVote.side == VoteSide.Against,
        }"
        :style="style"
        @mousedown="onMouseDown"
        @mouseup="onMouseUp"
        @touchstart.stop
    >
        <!-- Own vampires : the sides are the way to announce a vote -->
        <template v-if="isSelfControlled">
            <div class="vote-sides">
                <button
                    :disabled="disabledSides?.includes(VoteSide.InFavour)"
                    class="game-button small vote-in-favour"
                    :class="{ 'is-cast': castVote.side == VoteSide.InFavour }"
                    @click="emit('cast', VoteSide.InFavour)"
                >
                    {{ t('referendum.inFavour') }}
                </button>

                <button
                    :disabled="disabledSides?.includes(VoteSide.Against)"
                    class="game-button small vote-against"
                    :class="{ 'is-cast': castVote.side == VoteSide.Against }"
                    @click="emit('cast', VoteSide.Against)"
                >
                    {{ t('referendum.against') }}
                </button>
            </div>

            <div class="vote-amount">
                <slot name="amount" />
            </div>
        </template>

        <!--
        Other players' vampires : a compact read-only badge showing only the
        number cast. The side is read from the box background alone : neutral
        when the vampire abstains, green in favour, red against.
        -->
        <strong
            v-else
            class="vote-badge"
        >
            <slot name="badge" />
        </strong>
    </div>
</template>

<script setup lang="ts">
/**
 * The vote box of one vampire during a referendum.
 *
 * The box is anchored below its vampire on the tabletop, the same way the
 * floating actions and the action drop tooltip are. It only displays what it is
 * given : the owner decides which vampires get a box, what a click on a side
 * does (the `cast` event), and fills the amount slot (own vampires) and the
 * badge slot (other players' vampires, read-only).
 *
 * The box overlaps the cards, so the mouse and touch presses stop at the box :
 * Phaser also listens on the window, and would select or hover the card under
 * the click.
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useGameBusStore } from '@/client/store/bus.ts'
import { getCardRectangle, getScreenPoint, getScreenScale } from '@/client/game/utils.ts'
import { CastVote, VoteSide } from '@/shared/types/state.ts'
import { Vampire } from '@/shared/model/Card.ts'
import { useCanvasShield } from '@/client/game/composables/useCanvasShield.ts'

const props = defineProps<{
    vampire: Vampire
    castVote: CastVote
    // Only the vampires under your control are interactive
    isSelfControlled: boolean
    // A priscus casts ballots into the subreferendum rather than plain votes
    isBallot: boolean
    disabledSides?: VoteSide[]
}>()

const emit = defineEmits<{
    cast: [side: VoteSide]
}>()

defineSlots<{
    amount(): unknown
    badge(): unknown
}>()

const { onMouseDown, onMouseUp } = useCanvasShield()
const gameBus = useGameBusStore()

// Gap between the bottom of the card and the top of its box, in world units
const VOTE_BOX_GAP = 5

// Anchored just below the vampire, centered on it. A vampire whose game object
// is not on the tabletop yet gets no box.
const style = computed<Record<string, string> | null>(() => {
    const worldPoint = gameBus.cardsInGame[props.vampire.oid]?.getWorldPosition()
    if (!worldPoint) {
        return null
    }

    const { x, y } = getScreenPoint(worldPoint.x, worldPoint.y)
    const rect = getCardRectangle(props.vampire)
    const scale = getScreenScale()

    return {
        left: `${x}px`,
        top: `${y + (rect.height * scale) / 2 + VOTE_BOX_GAP * scale}px`,
        transform: `scale(${scale}) translateX(-50%)`,
    }
})
</script>

<style lang="scss">
.referendum-vote-box {
    position: absolute;
    transform-origin: top left;
    z-index: 1049;

    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;

    padding: 3px;
    border: solid 2px var(--ui-border);
    background: light-dark(rgba($pearl-grey, 0.92), $dusk-grey-3);
    color: var(--ui-panel-text);

    white-space: nowrap;
    user-select: none;

    .vote-sides,
    .vote-amount {
        display: flex;
        align-items: center;
        gap: 3px;
        font-size: 0.75rem;
    }

    .game-button.small {
        font-size: 0.72rem;
        padding: 2px 4px;
        min-width: 0;
    }

    // Compact read-only badge : just the number cast, the side carried by the
    // box background alone
    .vote-badge {
        font-size: 0.95rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    // The side this vampire currently votes for
    .vote-in-favour.is-cast {
        background: $dark-forest;
        border-color: $vibrant-emerald;
        color: $ghost-white;
    }

    .vote-against.is-cast {
        background: $wine-crimson;
        border-color: $warm-coral;
        color: $ghost-white;
    }

    &:hover {
        z-index: 1100;
    }

    // Nothing to click on : keep the box discreet and tight
    &.is-read-only {
        padding: 2px 6px;
        background: light-dark(rgba($pearl-grey, 0.75), $dusk-grey-3);
    }

    // Read-only side indicators : the background carries the vote on its own,
    // overriding the discreet neutral background above
    // The cast sides keep their dark green / red fills on both themes
    &.voted-in-favour {
        background: $dark-forest;
        color: var(--ui-text-on-dark);
    }

    &.voted-against {
        background: $wine-crimson;
        color: var(--ui-text-on-dark);
    }

    // Priscii cast ballots into the subreferendum : set their boxes apart
    &.is-ballot {
        border-color: var(--ui-accent-text);
    }
}
</style>
