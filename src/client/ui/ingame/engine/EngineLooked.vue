<template>
    <CentralPanel
        v-if="engine.looked"
        class="engine-looked"
        :title="t('engine.looked.title', { zone: engineLookedName(engine.looked) })"
    >
        <div class="engine-looked-cards">
            <EngineText :pieces="cards" />
            <template v-if="cards.length == 0">{{ t('engine.looked.noCard') }}</template>
        </div>
        <button
            class="game-button"
            @click="engine.looked = null"
        >
            {{ t('common.close') }}
        </button>
    </CentralPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'
import { useEngineStore } from '@/client/store/engine.ts'
import type { EngineTextSegment } from '@/client/engine/types.ts'
import { gameResources } from '@/shared/registries.ts'
import { isCryptId } from '@/shared/model/Card.ts'
import { cardDisplayName, engineLookedName } from '@/client/engine/labels.ts'

const engine = useEngineStore()

const cards = computed<EngineTextSegment[]>(() =>
    (engine.looked?.cards ?? []).flatMap((id, i) => [
        ...(i > 0 ? [{ text: ', ' }] : []),
        {
            text:
                gameResources.cardbase[String(id)] ?
                    cardDisplayName(String(id))
                :   t('engine.looked.unknownCard'),
            krcgId: String(id),
            isCrypt: isCryptId(id),
        },
    ]),
)
</script>

<style lang="scss" scoped>
.engine-looked {
    gap: 6px;

    .engine-looked-cards {
        text-align: center;
    }
}
</style>
