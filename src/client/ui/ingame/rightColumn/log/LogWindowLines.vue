<template>
    <div
        class="window-lines"
        :class="[row.windowKind, { child: isChild }]"
    >
        <!-- A window inside another : its own header, which folds it once it is over -->
        <button
            v-if="isChild"
            class="child-header"
            :disabled="live"
            :title="isFolded ? t('log.window.expand') : t('log.window.collapse')"
            :aria-expanded="!isFolded"
            @click="isUserFolded = !isUserFolded"
        >
            <Icon
                name="chevron-up"
                class="chevron"
                :class="{ folded: isFolded }"
            />
            <LogWindowTag
                :row="row"
                :live="live"
            />
        </button>

        <template v-if="!isFolded">
            <LogLine
                v-if="withHead"
                :entries="row.head.entries"
                :folded="row.head.folded"
                :showAuthor="authorHeads.has(row.head.key)"
                :timeVisible="false"
                :isMostRecent="false"
                :isHighlighted="false"
                readOnly
            />
            <template
                v-for="item in row.items"
                :key="item.key"
            >
                <LogLine
                    v-if="item.kind === 'line'"
                    :entries="item.entries"
                    :folded="item.folded"
                    :showAuthor="authorHeads.has(item.key)"
                    :timeVisible="false"
                    :isMostRecent="false"
                    :isHighlighted="false"
                    readOnly
                />
                <LogWindowLines
                    v-else
                    :row="item"
                    isChild
                />
            </template>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useLogWindowsStore } from '@/client/store/logWindows.ts'
import Icon from '@/client/ui/components/Icon.vue'
import LogLine from '@/client/ui/ingame/rightColumn/log/LogLine.vue'
import LogWindowTag from '@/client/ui/ingame/rightColumn/log/LogWindowTag.vue'
import { LineRow, WindowRow } from '@/client/ui/ingame/rightColumn/log/logRows.ts'

// What happened in a window, read only. `withHead` : the first line is shown too ( not when the log
// shows it above )
const {
    row,
    isChild = false,
    withHead = true,
} = defineProps<{
    row: WindowRow
    // A window inside another one
    isChild?: boolean
    withHead?: boolean
}>()

const windows = useLogWindowsStore()

const live = computed(() => windows.isLive(row))

function authorOf(line: LineRow): string | undefined {
    return line.entries[0].authorName
}

// The lines that head a block of lines of the same author, as in the log : the author is written
// above them. A window inside this one breaks the block. Without the first line ( shown above by
// the log ), the block of its author goes on
const authorHeads = computed(() => {
    const heads = new Set<string>()
    let previous = withHead ? undefined : authorOf(row.head)
    for (const line of withHead ? [row.head, ...row.items] : row.items) {
        if (line.kind === 'window') {
            previous = undefined
            continue
        }
        const author = authorOf(line)
        if (author !== previous) {
            heads.add(line.key)
        }
        previous = author
    }
    return heads
})

// A window inside another one is folded once it is over, if the reader wants
const isUserFolded = ref(false)
const isFolded = computed(() => isChild && isUserFolded.value && !live.value)
</script>

<style lang="scss" scoped>
.window-lines {
    @include window-kind-colors;

    // A window inside another : its tint, indented
    &.child {
        @include window-tint;
        margin: 3px 0 3px 6px;
    }

    .child-header {
        display: flex;
        align-items: center;
        gap: 4px;
        width: 100%;
        padding: 1px 6px 1px 4px;
        border: none;
        background: color-mix(in srgb, var(--window-color) 16%, transparent);
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;

        &:disabled {
            cursor: default;
        }

        // Down when the window is open, to the right when it is folded
        .chevron {
            width: 0.9em;
            height: 0.9em;
            transform: rotate(180deg);

            &.folded {
                transform: rotate(90deg);
            }
        }
    }
}
</style>
