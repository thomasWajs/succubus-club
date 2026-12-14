<template>
    <div
        class="log-window"
        :class="[row.windowKind, { live: inPanel }]"
    >
        <!-- The line opening the window, as any line of the log. What the window is, and the ways
        to read it, are at its end. While it is in progress its lines are in the panel under the
        log, nowhere else -->
        <LogLine
            :entries="row.head.entries"
            :folded="row.head.folded"
            :showAuthor="row.head.showAuthor"
            :timeVisible="timeVisible"
            :isMostRecent="isMostRecent"
            :isHighlighted="isHighlighted"
            :activates="!inPanel"
            @link="emit('link', $event)"
            @activate="isExpanded = !isExpanded"
        >
            <template #trail>
                <span class="window-controls">
                    <LogWindowTag
                        :row="row"
                        :live="live"
                    />
                    <button
                        v-if="!inPanel"
                        class="control-button"
                        :title="isExpanded ? t('log.window.collapse') : t('log.window.expand')"
                        :aria-expanded="isExpanded"
                        @click.stop="isExpanded = !isExpanded"
                    >
                        <Icon
                            name="chevron-up"
                            class="chevron"
                            :class="{ open: isExpanded }"
                        />
                    </button>
                </span>
            </template>
        </LogLine>

        <!-- What closed it : the result of the action, the tally of a referendum. Unfolded, it is
        the last line of the window -->
        <div
            v-if="endText && !isExpanded && !inPanel"
            class="window-end"
        >
            <EngineText
                v-if="endText.engine"
                :text="endText.engine"
            />
            <span
                v-else
                v-html="endText.html"
            />
        </div>

        <div
            v-if="isExpanded && !inPanel"
            class="window-body"
        >
            <LogWindowLines
                :row="row"
                :withHead="false"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { useLogWindowsStore } from '@/client/store/logWindows.ts'
import Icon from '@/client/ui/components/Icon.vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import LogLine from '@/client/ui/ingame/rightColumn/log/LogLine.vue'
import LogWindowLines from '@/client/ui/ingame/rightColumn/log/LogWindowLines.vue'
import LogWindowTag from '@/client/ui/ingame/rightColumn/log/LogWindowTag.vue'
import {
    groupLineText,
    isEngineEntry,
    LogLink,
    WindowRow,
} from '@/client/ui/ingame/rightColumn/log/logRows.ts'
import { lineText, logEntryCard, logTextHtml } from '@/client/ui/ingame/rightColumn/log/logText.ts'

const { row } = defineProps<{
    row: WindowRow
    // The time toggle of the log bar
    timeVisible: boolean
    isMostRecent: boolean
    // Linked to the hovered undo
    isHighlighted: boolean
}>()

const emit = defineEmits<{
    link: [link: LogLink | null]
}>()

const windows = useLogWindowsStore()

const live = computed(() => windows.isLive(row))
// Its lines are in the panel : in progress, or the game waits on it
const inPanel = computed(() => windows.isInPanel(row))

// A past window is read unfolded in place ( the one in progress is in the panel )
const isExpanded = ref(false)

// The line that closed the window, when it is not its first line
const endText = computed(() => {
    const end = row.end
    if (!end || end === row.head.entries[0]) {
        return null
    }
    if (isEngineEntry(end)) {
        return { engine: end.engineText, html: '' }
    }
    return {
        engine: undefined,
        html: logTextHtml(lineText(groupLineText([end])), logEntryCard(end)),
    }
})
</script>

<style lang="scss" scoped>
// The window is one block under a light tint of its kind : its first line, which keeps the bar of
// its author, then its result
.log-window {
    @include window-kind-colors;
    @include window-tint;

    // Two windows in a row : a gap, so their tints do not merge into one block
    & + .log-window {
        margin-top: 5px;
    }

    // At the end of the first line, right-aligned below it when it does not fit
    .window-controls {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
    }

    .control-button {
        display: inline-flex;
        align-items: center;
        padding: 1px;
        border: none;
        background: none;
        color: var(--ui-panel-text-muted);
        cursor: pointer;

        &:hover {
            color: var(--ui-panel-text);
        }

        // Down when unfolded, to the right when folded
        .chevron {
            transform: rotate(90deg);

            &.open {
                transform: rotate(180deg);
            }
        }
    }

    // One line, cut short : the lines are in the window. Aligned on the text of the lines above
    .window-end {
        overflow: hidden;
        padding: 0 4px 2px 10px;
        color: var(--ui-panel-text-muted);
        font-size: 12px;
        line-height: 1.5;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .window-body {
        padding: 2px 0;
    }
}
</style>
