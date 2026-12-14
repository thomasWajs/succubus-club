<template>
    <div
        id="EngineLookedActions"
        :style="actionsStyle"
    >
        <div class="actions-heading">
            <span>{{ t('wieldStack.cards', { count: looked.cards.length }) }}</span>
        </div>

        <div class="looked-title">
            {{ t('engine.looked.title', { zone: engineLookedName(looked) }) }}
        </div>

        <button
            class="game-button looked-close"
            @click="emit('close')"
        >
            {{ t('common.close') }}
        </button>
    </div>
</template>

<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { engineLookedName } from '@/client/engine/labels.ts'
import type { EngineLooked } from '@/client/engine/types.ts'

defineProps<{
    looked: EngineLooked
    actionsStyle: CSSProperties
}>()

const emit = defineEmits<{ close: [] }>()
</script>

<style scoped lang="scss">
#EngineLookedActions {
    @include wield-actions-panel;
}

.actions-heading {
    font-size: 18px;
    font-weight: bold;
    color: light-dark($ash-grey, $dusk-grey-9);
}

.looked-title {
    margin: 10px 0;
}

.looked-close {
    margin: 5px 0;
}
</style>
