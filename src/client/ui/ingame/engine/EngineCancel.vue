<template>
    <CentralPanel
        v-if="cancelable.length > 0"
        class="engine-cancel"
        :title="t('engine.cancel.title')"
    >
        <div
            v-for="card in cancelable"
            :key="card.oid"
            class="engine-cancel-card"
        >
            <I18nT
                keypath="engine.cancel.plays"
                scope="global"
                tag="span"
            >
                <template #player
                    ><strong
                        class="inline-player-name"
                        :style="playerTagStyle(card.owner)"
                        >{{ card.owner.shortName }}</strong
                    ></template
                >
                <template #card>
                    <EngineText :pieces="[cardPiece(card)]" />
                </template>
            </I18nT>
        </div>

        <div class="engine-cancel-hint">{{ t('engine.cancel.hint') }}</div>
    </CentralPanel>
</template>

<script setup lang="ts">
/**
 * A card is being played and a card the user can play cancels it : who plays it, and what to do.
 * The card itself stands out on the table ( see engineCancelable ).
 */
import { I18nT } from 'vue-i18n'
import { playerTagStyle } from '@/client/colors.ts'
import { t } from '@/client/i18n/index.ts'
import { engineCancelable } from '@/client/engine/interaction.ts'
import type { EngineTextSegment } from '@/client/engine/types.ts'
import type { Card } from '@/shared/model/Card.ts'
import CentralPanel from '@/client/ui/ingame/topArea/central/CentralPanel.vue'
import EngineText from '@/client/ui/ingame/engine/EngineText.vue'

const cancelable = engineCancelable

// The name of the card is a link to it, as in the other texts of the box
function cardPiece(card: Card): EngineTextSegment {
    return { text: card.displayName, krcgId: card.krcgId, isCrypt: card.isCrypt }
}
</script>

<style lang="scss">
.central-panel.engine-cancel {
    gap: 4px;
    font-size: 15px;
    text-align: center;
    // The accent on its left tells the card is at stake
    border-left: solid 4px var(--ui-danger-text);

    .engine-cancel-hint {
        font-size: 14px;
    }
}
</style>
