<template>
    <span
        class="window-tag"
        :class="row.windowKind"
    >
        <span class="kind">{{ t(KIND_IDS[row.windowKind]) }}</span>
        <span
            v-if="live"
            class="state live"
        >
            {{ t('log.window.inProgress') }}
        </span>
        <!-- Never ended : a turn went by, or the next action began -->
        <span
            v-else-if="!row.end"
            class="state"
        >
            {{ t('log.window.cut') }}
        </span>
        <span class="count">{{ t('log.window.lines', { count: windowLineCount(row) }) }}</span>
    </span>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
import { WindowRow, windowLineCount } from '@/client/ui/ingame/rightColumn/log/logRows.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import type { LogWindowKind } from '@/shared/types/history.ts'

const KIND_IDS: Record<LogWindowKind, I18NMessageId> = {
    action: 'log.window.action',
    combat: 'log.window.combat',
    referendum: 'log.window.referendum',
}

defineProps<{
    row: WindowRow
    // In progress, in the game as well as in the log
    live: boolean
}>()
</script>

<style lang="scss" scoped>
.window-tag {
    @include window-kind-colors;
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    font-size: 11px;
    line-height: 15px;
    white-space: nowrap;

    .kind {
        color: var(--window-color);
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    .state {
        color: var(--ui-panel-text);
        font-style: italic;

        &.live {
            animation: windowBreath 1.6s ease-in-out infinite;
        }
    }

    .count {
        color: var(--ui-panel-text-muted);
        font-variant-numeric: tabular-nums;
    }
}

@keyframes windowBreath {
    0%,
    100% {
        opacity: 1;
    }
    50% {
        opacity: 0.4;
    }
}
</style>
