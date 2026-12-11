<template>
    <CentralPanel
        v-if="engine.played.length > 0"
        class="engine-played"
        :title="t('engine.played.title')"
        :style="{ minHeight: minHeight }"
    >
        <div
            ref="lines"
            class="engine-played-lines"
            :style="{ clipPath: `inset(${clipTop}px 0 0 0)` }"
            @scroll="fitLines"
        >
            <div
                v-for="(row, i) in playedRows"
                :key="i"
                class="engine-played-line"
                @mouseenter="hoverEngineCard(engineOptionCards(row.play.option)[0])"
                @mouseleave="hoverEngineCard(null)"
            >
                <template v-if="row.summary">
                    <EngineText :text="row.summary.text" />
                    <DisciplineIcon
                        v-for="icon in row.summary.icons"
                        :key="`${icon.discipline}:${icon.level}`"
                        :discipline="icon.discipline"
                        :level="icon.level"
                    />
                </template>
                <template v-else>
                    <strong>{{ row.play.player }}</strong> : <EngineText :text="row.play.text" />
                </template>
            </div>
        </div>
    </CentralPanel>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { t } from '@/client/i18n/index.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineCard, engineOptionCards } from '@/client/engine/session.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import DisciplineIcon from '@/client/ui/components/DisciplineIcon.vue'
import { gameResources } from '@/shared/registries.ts'
import { type Discipline, DisciplineLevel } from '@/shared/const/model.ts'
import { cardDisplayName, engineModeAsDisciplineUses } from '@/client/engine/labels.ts'
import type { OptionView } from '@/client/engine/api.ts'

const engine = useEngineStore()
const playedRows = computed(() =>
    engine.played.map(play => ({ play, summary: short(play.option, play.player) })),
)

const lines = ref<HTMLElement | null>(null)
const minHeight = ref<string | undefined>(undefined)
const clipTop = ref(0)

function fitLines() {
    const box = lines.value
    const panel = box?.parentElement
    const items = box ? [...box.children].filter(item => item instanceof HTMLElement) : []
    const latest = items.at(-1)
    if (!box || !panel || !latest || latest.offsetHeight == 0) {
        return
    }
    const chrome = panel.offsetHeight - box.offsetHeight
    minHeight.value = `${chrome + latest.offsetHeight}px`
    const first = items.find(item => item.offsetTop >= box.scrollTop - 0.5)
    clipTop.value = first ? Math.max(0, first.offsetTop - box.scrollTop) : 0
}

watch(
    () => engine.played.length,
    async () => {
        await nextTick()
        if (lines.value) {
            lines.value.scrollTop = lines.value.scrollHeight
        }
        fitLines()
    },
    { immediate: true },
)

const resizes = new ResizeObserver(() => fitLines())
watch(lines, (box, previous) => {
    if (previous) {
        resizes.unobserve(previous)
    }
    if (box) {
        resizes.observe(box)
    }
})
onBeforeUnmount(() => resizes.disconnect())

function short(
    option: OptionView,
    player: string,
): { text: string; icons: { discipline: Discipline; level: DisciplineLevel }[] } | null {
    const id = option.card?.id
    const card = id && gameResources.cardbase[id] ? cardDisplayName(String(id)) : undefined
    if (option.kind != 'play' || !card) {
        return null
    }
    const actor = engineActor(option)
    const who = actor ?? player
    if (!who) {
        return null
    }
    return {
        text: t('engine.played.plays', { who, card }),
        icons: engineModeAsDisciplineUses(option.mode),
    }
}

function engineActor(option: OptionView): string | undefined {
    return engineCard(option.actor)?.displayName
}
</script>

<style lang="scss">
.central-panel.engine-played {
    gap: 2px;
    font-size: 14px;
    padding-top: 0.25rem;
    padding-bottom: 0.25rem;
    flex: 0 1 auto;
    overflow: hidden;

    .engine-played-lines {
        position: relative;
        align-self: stretch;
        min-height: 0;
        overflow-y: auto;
        scroll-snap-type: y mandatory;
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    .engine-played-line {
        flex-shrink: 0;
        scroll-snap-align: end;
        cursor: default;

        // Apart from the text, and from each other
        .discipline-icon {
            margin-left: 0.25em;
        }
    }
}
</style>
