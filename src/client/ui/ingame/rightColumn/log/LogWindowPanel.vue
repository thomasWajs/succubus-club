<template>
    <!-- Under the log, only while there is a window to show : it shrinks the log as it comes -->
    <Transition name="window-panel">
        <div
            v-if="windows.panelWindow"
            class="window-panel-grow"
        >
            <div class="window-panel-clip">
                <section
                    v-if="displayed"
                    class="window-panel"
                    :class="displayed.windowKind"
                >
                    <header class="panel-header">
                        <LogWindowTag
                            :row="displayed"
                            :live="windows.isLive(displayed)"
                        />
                        <!-- What the action is, as the log words it -->
                        <span
                            v-if="displayed.windowKind === 'action' && title"
                            class="panel-title"
                            :title="title"
                        >
                            {{ title }}
                        </span>
                    </header>
                    <div
                        ref="lines"
                        class="panel-lines"
                        @scroll="onScroll"
                    >
                        <LogWindowLines :row="displayed" />
                    </div>
                </section>
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { translate } from '@/client/i18n/index.ts'
import { useLogWindowsStore } from '@/client/store/logWindows.ts'
import LogWindowLines from '@/client/ui/ingame/rightColumn/log/LogWindowLines.vue'
import LogWindowTag from '@/client/ui/ingame/rightColumn/log/LogWindowTag.vue'
import { WindowRow } from '@/client/ui/ingame/rightColumn/log/logRows.ts'

const windows = useLogWindowsStore()

// What the panel shows, kept while it goes out
const displayed = shallowRef<WindowRow | null>(windows.panelWindow)

const title = computed(() => (windows.actionTitle ? translate(windows.actionTitle) : ''))

const lines = ref<HTMLDivElement>()
// The lines follow the window as it goes on, unless the reader scrolled up
let isStuck = true

function onScroll() {
    const scroller = lines.value
    if (scroller) {
        isStuck = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 24
    }
}

watch(
    () => windows.panelWindow,
    (shown, before) => {
        if (!shown) {
            return
        }
        // Another window : from its start
        if (shown.head.entries[0] !== before?.head.entries[0]) {
            isStuck = true
        }
        displayed.value = shown
        nextTick(() => {
            if (isStuck && lines.value) {
                lines.value.scrollTop = lines.value.scrollHeight
            }
        })
    },
    { immediate: true },
)
</script>

<style lang="scss" scoped>
// The row grows from nothing to the height of the panel, so the log above gives way smoothly
.window-panel-grow {
    display: grid;
    flex-shrink: 0;
    grid-template-rows: 1fr;
}

.window-panel-clip {
    min-height: 0;
    overflow: hidden;
}

.window-panel-enter-active,
.window-panel-leave-active {
    transition: grid-template-rows 0.3s ease;
}

.window-panel-enter-from,
.window-panel-leave-to {
    grid-template-rows: 0fr;
}

.window-panel {
    @include window-kind-colors;
    margin-top: 6px;
    border-top: solid 1px var(--window-color);
    font-size: 14px;

    .panel-header {
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding: 2px 4px 2px 7px;
        background: color-mix(in srgb, var(--window-color) 18%, transparent);
    }

    // After the tag, cut short when it does not fit
    .panel-title {
        flex: 1 1 0;
        min-width: 0;
        overflow: hidden;
        font-size: 12px;
        text-align: right;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .panel-lines {
        max-height: min(240px, 35vh);
        overflow-x: hidden;
        overflow-y: auto;
        background: color-mix(in srgb, var(--window-color) 6%, transparent);
    }
}
</style>
