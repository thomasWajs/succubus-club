<template>
    <div class="user-manual">
        <section class="manual-section">
            <h2 class="section-title">{{ t('manual.goodToKnow.title') }}</h2>
            <div class="info-list">
                <div class="info-item">{{ t('manual.goodToKnow.logs') }}</div>
                <div class="info-item">{{ t('manual.goodToKnow.uncontrolled') }}</div>
                <I18nT
                    keypath="manual.goodToKnow.preferences"
                    scope="global"
                    tag="div"
                    class="info-item"
                >
                    <template #link
                        ><a
                            href="#"
                            class="preferences-link"
                            @click.prevent="openPreferences"
                            >{{ t('manual.goodToKnow.preferencesLink') }}</a
                        ></template
                    >
                </I18nT>
            </div>
        </section>

        <section class="manual-section">
            <h2 class="section-title">{{ t('manual.mouse.title') }}</h2>
            <div class="controls-list">
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.clickDeck') }}</span>
                    <span class="result">{{ t('manual.mouse.draw') }}</span>
                </div>
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.clickCard') }}</span>
                    <span class="result">{{ t('manual.mouse.select') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"
                        ><kbd>{{ t('manual.keys.ctrl') }}</kbd> +
                        {{ t('manual.mouse.clickCard') }}</span
                    >
                    <span class="result">{{ t('manual.mouse.addToSelection') }}</span>
                </div>
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.areaSelect') }}</span>
                    <span class="result">{{ t('manual.mouse.groupSelection') }}</span>
                </div>
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.dragDrop') }}</span>
                    <span class="result">{{ t('manual.mouse.moveSelection') }}</span>
                </div>
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.rightClick') }}</span>
                    <span class="result">{{ t('manual.mouse.contextMenu') }}</span>
                </div>
                <div class="control-item">
                    <span class="action">{{ t('manual.mouse.doubleClick') }}</span>
                    <span class="result">{{ t('manual.mouse.lockUnlock') }}</span>
                </div>
            </div>
        </section>

        <section class="manual-section">
            <h2 class="section-title">{{ t('manual.shortcuts.title') }}</h2>
            <div class="controls-list">
                <div class="control-item">
                    <span class="action"
                        ><kbd>{{ t('manual.keys.backspace') }}</kbd></span
                    >
                    <span class="result">{{ t('manual.shortcuts.undo') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"
                        ><kbd>→</kbd> / <kbd>{{ t('manual.keys.space') }}</kbd></span
                    >
                    <span class="result">{{ t('commands.nextPhase') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>←</kbd></span>
                    <span class="result">{{ t('commands.previousPhase') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>1</kbd>...<kbd>5</kbd></span>
                    <span class="result">{{ t('manual.shortcuts.goToPhase') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"
                        ><kbd>{{ t('manual.keys.enter') }}</kbd></span
                    >
                    <span class="result">{{ t('manual.shortcuts.nextTurn') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>Z</kbd></span>
                    <span class="result">{{ t('commands.zoomCard') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>D</kbd></span>
                    <span class="result">{{ t('manual.shortcuts.drawLibrary') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>C</kbd></span>
                    <span class="result">{{ t('manual.shortcuts.drawCrypt') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>+</kbd></span>
                    <span class="result">{{ t('commands.gainBlood') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>-</kbd></span>
                    <span class="result">{{ t('commands.burnBlood') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"
                        ><kbd>{{ t('manual.keys.alt') }}</kbd> + <kbd>+</kbd></span
                    >
                    <span class="result">{{ t('commands.gainPool') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"
                        ><kbd>{{ t('manual.keys.alt') }}</kbd> + <kbd>-</kbd></span
                    >
                    <span class="result">{{ t('commands.burnPool') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>A</kbd></span>
                    <span class="result">{{ t('commands.moveToAshHeap') }}</span>
                </div>
                <div class="control-item">
                    <span class="action"><kbd>T</kbd></span>
                    <span class="result">{{ t('commands.declareTarget') }}</span>
                </div>
            </div>
        </section>

        <!-- Commented pending camera fixes. See https://github.com/thomasWajs/succubus-club/issues/12 -->
        <!--
        <section class="manual-section">
            <h2 class="section-title">Camera</h2>
            <div class="controls-list">
                <div class="control-item">
                    <span class="action"><Icon name="mouse" /> Wheel</span>
                    <span class="result">Zoom in/out</span>
                </div>
                <div class="control-item">
                    <span class="action"><Icon name="mouse" /> Middle click + Move</span>
                    <span class="result">Move</span>
                </div>
                <div class="controls-list">
                    <div class="control-item">
                        <span class="action"><kbd>M</kbd></span>
                        <span class="result">Reset Camera</span>
                    </div>
                </div>
            </div>
        </section>
        -->
    </div>
</template>

<script setup lang="ts">
import { I18nT } from 'vue-i18n'
import { useBusStore } from '@/client/store/bus.ts'
import { t } from '@/client/i18n/index.ts'

const bus = useBusStore()

function openPreferences() {
    bus.userPanelInitialTab = 'preferences'
    bus.isUserProfilePanelOpen = true
}
</script>

<style lang="scss" scoped>
.user-manual {
    max-width: 500px;
    margin: auto;
}

.manual-section {
    margin-bottom: 0.5rem;
}

// Flat rows, muted gestures, the result as the readable part
.section-title {
    @include ui-title;
    color: var(--ui-panel-text-muted);
    font-size: 1rem;
    margin: 0 0 0.5rem 0;
    padding-bottom: 0.25rem;
    border-bottom: 1px solid var(--ui-border);
}

.controls-list,
.info-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

.info-item,
.control-item {
    color: var(--ui-panel-text);
    background: var(--ui-raised-bg);
    padding: 8px 10px;
    font-size: 14px;
}

.info-item {
    background-color: light-dark(rgba($lighter-teal, 0.5), $dusk-grey-5);
}

.info-item::before {
    content: '✓';
    margin-right: 0.25rem;
    color: light-dark($shadow-grey, $violet);
}

// Light theme : the link blue barely reads on the teal item, so dark text, underlined to read as a link
.preferences-link {
    color: light-dark($shadow-grey, $link-blue);
    font-weight: 600;
    text-decoration: underline;
    @include dark-ui {
        font-weight: normal;
        text-decoration: none;
    }

    &:hover {
        text-decoration: underline;
    }
}

.control-item {
    display: flex;
    align-items: center;
    justify-content: space-between;

    .action {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        color: var(--ui-panel-text-muted);
    }

    .result {
        font-style: italic;
        font-weight: 600;
        flex: 1;
        text-align: right;
    }
}
</style>
