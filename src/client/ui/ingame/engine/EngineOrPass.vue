<template>
    <span class="engine-or-pass">
        <span
            v-if="!alone"
            class="engine-or-pass-or"
            >{{ t('engine.choices.or') }}</span
        >
        <EngineButton
            class="small"
            :text="engineDeclinesBlock(option) ? t('engine.declineBlock') : t('engine.pass')"
            :title="option.text ?? undefined"
            @click="choose"
        />
    </span>
</template>

<script setup lang="ts">
/**
 * "or Pass", in the last row of the buttons of a decision : passing is one of the choices, and the
 * player is looking at them, not at the fixed pass button at the top of the screen. It stays on one
 * line with its "or", which does not wrap away from the button. When a block may be attempted, the
 * pass is "No block" : the player cannot know it is a pass, so it is always offered, alone when
 * there is nothing else.
 */
import { t } from '@/client/i18n/index.ts'
import { hoverEngineCard } from '@/client/engine/cardCloseUp.ts'
import { engineChooseOption } from '@/client/engine/session.ts'
import { engineDeclinesBlock } from '@/client/engine/interaction.ts'
import type { OptionView } from '@/client/engine/api.ts'
import EngineButton from '@/client/ui/ingame/engine/EngineButton.vue'

const { option } = defineProps<{
    // The pass the engine offers ( enginePlainPass )
    option: OptionView
    // Nothing else to choose : the button stands alone, with no "or" before it
    alone?: boolean
}>()

function choose() {
    hoverEngineCard(null)
    engineChooseOption(option.index)
}
</script>

<style lang="scss">
.engine-or-pass {
    // A flex item of the row of buttons : the "or" and its button stay together
    flex: 0 1 auto;
    max-width: 100%;
    display: flex;
    align-items: center;
    gap: 6px;

    .engine-or-pass-or {
        color: var(--ui-label-text);
        font-size: 13px;
        font-style: italic;
    }

    .game-button.engine-button {
        min-width: 0;
        @include engine-pass-button;
    }
}
</style>
