<template>
    <!-- A real button : bordered, unlike the info tags of the log -->
    <button
        v-if="hasUndo"
        class="undo-button"
        :title="t('rightColumn.undoTitle')"
        @click.stop="undo()"
    >
        <Icon name="undo" />
    </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { undoLastAction } from '@/client/state/gameMutations.ts'
import { engineUndoStep } from '@/client/engine/session.ts'
import Icon from '@/client/ui/components/Icon.vue'
import { GameMutationId } from '@/shared/state/gameMutations.ts'
import { LogEntry } from '@/shared/types/history.ts'

const { mutationIds, entries } = defineProps<{
    // The mutations of the row
    mutationIds: GameMutationId[]
    // The entries of the row
    entries: LogEntry[]
}>()

const history = useHistoryStore()

// The undo button sits on the last action of the self player that can still be undone. In a game
// of the rules engine, on the last line its undo does not leave out
const hasUndo = computed(() => {
    const mutation = history.nextCancellableMutation
    if (mutation !== null) {
        return mutationIds.includes(mutation.id)
    }
    const entry = history.nextEngineUndoEntry
    return entry !== null && entries.includes(entry)
})

function undo() {
    if (history.nextCancellableMutation !== null) {
        undoLastAction()
    } else {
        engineUndoStep()
    }
}
</script>

<style lang="scss" scoped>
.undo-button {
    @include icon-button;
    flex-shrink: 0;
    width: 20px;
    height: 18px;
    font-size: 13px;
    color: var(--ui-danger-text);
    border: solid 1px currentColor;
    opacity: 0.8;
    transition: opacity 0.15s ease;

    &:hover {
        opacity: 1;
        background: light-dark(rgba($blood-red, 0.12), rgba($rose-red, 0.15));
    }
}
</style>
