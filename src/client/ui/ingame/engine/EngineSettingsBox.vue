<template>
    <!-- Clips the box where it slides into the right column, and lets the table beneath be reached
    everywhere the box and its tab are not -->
    <div
        class="engine-settings-dock"
        :style="style"
    >
        <!-- What is left of the box once folded, against the column : the way to unfold it -->
        <button
            class="engine-settings-surface engine-settings-tab"
            :class="{ shown: settings.boxCollapsed }"
            :tabindex="settings.boxCollapsed ? 0 : -1"
            :title="t('engine.settings.expand')"
            :aria-label="t('engine.settings.expand')"
            @click="settings.setBoxCollapsed(false)"
            @pointermove="forwardPointerEvent"
            @pointerup="forwardPointerEvent"
        >
            <Icon name="bot" />
            <Icon name="panel-unfold" />
        </button>

        <div
            class="context-menu engine-settings-surface engine-settings-box"
            :class="{ collapsed: settings.boxCollapsed }"
            role="group"
            :aria-label="t('engine.settings.title')"
            :inert="settings.boxCollapsed"
            @pointermove="forwardPointerEvent"
            @pointerup="forwardPointerEvent"
        >
            <div class="engine-settings-head">
                <Icon name="bot" />
                <span class="engine-settings-title">{{ t('engine.settings.speed.title') }}</span>
                <span class="engine-settings-speed-name">{{
                    t(SPEED_LABELS[settings.speed])
                }}</span>
                <button
                    class="engine-settings-fold"
                    :title="t('engine.settings.collapse')"
                    :aria-label="t('engine.settings.collapse')"
                    @click="settings.setBoxCollapsed(true)"
                >
                    <Icon name="panel-fold" />
                </button>
            </div>

            <div
                class="engine-settings-speeds"
                role="radiogroup"
                :aria-label="t('engine.settings.speed.title')"
            >
                <button
                    v-for="speed in ENGINE_BOT_SPEEDS"
                    :key="speed"
                    class="engine-settings-speed"
                    :class="{ selected: settings.speed == speed }"
                    role="radio"
                    :aria-checked="settings.speed == speed"
                    :title="t(SPEED_LABELS[speed])"
                    :aria-label="t(SPEED_LABELS[speed])"
                    @click="settings.setSpeed(speed)"
                >
                    <Icon :name="SPEED_ICONS[speed]" />
                </button>
            </div>

            <div class="engine-settings-switches">
                <SwitchToggle
                    :model-value="settings.promptMode == 'smart'"
                    :title="t('engine.settings.smartTitle')"
                    @update:model-value="setSmart"
                >
                    {{ t('engine.settings.smart') }}
                </SwitchToggle>

                <SwitchToggle
                    :model-value="settings.pauseAfterActions"
                    :title="t('engine.settings.pauseTitle')"
                    @update:model-value="setPause"
                >
                    {{ t('engine.settings.pause') }}
                </SwitchToggle>

                <SwitchToggle
                    :model-value="settings.dontBlock"
                    :title="t('engine.settings.dontBlockTitle')"
                    @update:model-value="setDontBlock"
                >
                    {{ t('engine.settings.dontBlock') }}
                </SwitchToggle>

                <SwitchToggle
                    :model-value="settings.dontCancel"
                    :title="t('engine.settings.dontCancelTitle')"
                    @update:model-value="setDontCancel"
                >
                    {{ t('engine.settings.dontCancel') }}
                </SwitchToggle>

                <SwitchToggle
                    :model-value="engine.pathsDeclined"
                    :title="t('engine.settings.pathsTitle')"
                    @update:model-value="engineDeclinePaths"
                >
                    {{ t('engine.settings.paths') }}
                </SwitchToggle>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
/**
 * The settings of the bots and of the engine, shown in the corner of the table under the play area
 * of the bottom right player, against the right column, which the box folds into : how fast the bots play, whether the game waits for the
 * user at the end of what they did, how much the engine asks of the user, and the moments it
 * passes at for them ( a block attempt, a card that could be canceled ), and whether the paths a
 * Sabbat vampire may follow are offered, which holds for the game under way only.
 */
import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'
import { ENGINE_SETTINGS_BOX_WIDTH, WORLD_HEIGHT } from '@/shared/const/game.ts'
import {
    engineContinue,
    engineDeclinePaths,
    engineSettingsChanged,
} from '@/client/engine/session.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import {
    ENGINE_BOT_SPEEDS,
    type EngineBotSpeed,
    useEngineSettingsStore,
} from '@/client/store/engineSettings.ts'
import { display } from '@/client/game/display.ts'
import { useWorldOrigin } from '@/client/game/composables/useWorldOrigin.ts'
import { forwardPointerEvent } from '@/client/ui/composables/canvasPointer.ts'
import { IconName } from '@/client/resources/icons.ts'
import Icon from '@/client/ui/components/Icon.vue'
import SwitchToggle from '@/client/ui/components/SwitchToggle.vue'

const SPEED_LABELS: Record<EngineBotSpeed, I18NMessageId> = {
    instant: 'engine.settings.speed.instant',
    fast: 'engine.settings.speed.fast',
    moderate: 'engine.settings.speed.moderate',
    slow: 'engine.settings.speed.slow',
}

// The more chevrons, the faster
const SPEED_ICONS: Record<EngineBotSpeed, IconName> = {
    instant: 'speed-instant',
    fast: 'speed-fast',
    moderate: 'speed-moderate',
    slow: 'speed-slow',
}

const settings = useEngineSettingsStore()
const engine = useEngineStore()
const worldOrigin = useWorldOrigin()

// Laid over the table like the top area, scaled as the table is. It sticks to the right column,
// wherever the table is on a wide screen, and hangs from the bottom edge of the cards in hand,
// whatever its height : it is the one of its content
const style = computed(() => ({
    width: `${ENGINE_SETTINGS_BOX_WIDTH}px`,
    left: `${display.actualWidth - ENGINE_SETTINGS_BOX_WIDTH * display.scale}px`,
    top: `${WORLD_HEIGHT * display.scale + worldOrigin.value.y - 5}px`,
    transform: `scale(${display.scale}) translateY(-100%)`,
}))

function setPause(pause: boolean) {
    settings.setPauseAfterActions(pause)
    // The game that waits for the user does not, any more
    if (!pause) {
        engineContinue()
    }
}

// The engine asks the decision pending again under the new mode
function setSmart(smart: boolean) {
    settings.setPromptMode(smart ? 'smart' : 'all')
    engineSettingsChanged()
}

// Told to the engine like the prompt mode : the decision pending is asked again under it
function setDontBlock(dontBlock: boolean) {
    settings.setDontBlock(dontBlock)
    engineSettingsChanged()
}

function setDontCancel(dontCancel: boolean) {
    settings.setDontCancel(dontCancel)
    engineSettingsChanged()
}
</script>

<style lang="scss" scoped>
// Only the box and its tab catch the pointer : the table is reached through the rest
.engine-settings-dock {
    position: absolute;
    z-index: 1050;
    display: flex;
    box-sizing: border-box;
    overflow: hidden;
    transform-origin: top left;
    pointer-events: none;
}

// The surface of the right column, which the box and its tab are against
.engine-settings-surface {
    border-color: var(--ui-column-border);
    background-color: var(--ui-column-bg);
    color: var(--ui-contrast-text);
    font-family: $ui-font;
    background-image: linear-gradient(150deg, $fog-grey, $cloud-grey);
    @include dark-ui {
        background-image: none;
    }
}

// Folded, it slides to the right, into the column : the dock clips it
.engine-settings-box {
    height: 200px;
    max-height: 200px;
    min-height: 200px;

    // Over the absolute position of the menus
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    box-sizing: border-box;
    gap: 4px;
    padding: 5px 6px;
    pointer-events: auto;
    transition: transform 0.2s ease;

    &.collapsed {
        transform: translateX(100%);
    }
}

// What stays of the box once folded : a tab against the column, on the spot the box left
.engine-settings-tab {
    position: absolute;
    right: 0;
    bottom: 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    box-sizing: border-box;
    width: 26px;
    height: 56px;
    padding: 0;
    border-style: solid;
    // Flush against the column
    border-width: 1px 0 1px 1px;
    font-size: 16px;
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease;

    &.shown {
        opacity: 1;
        pointer-events: auto;
    }

    &:hover {
        border-color: var(--ui-accent-line);
    }
}

// A button of its own, framed and pushed to the far end of the header : not to be read with the
// name of the speed next to the title
.engine-settings-fold {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    margin-left: auto;
    padding: 0;
    border: solid 1px var(--ui-control-border);
    background: var(--ui-control-bg);
    color: var(--ui-contrast-text);
    font-size: 16px;
    cursor: pointer;

    &:hover {
        background: var(--ui-menu-hover-bg);
    }
}

// The title of the speed, and the name of the one chosen, which the icons alone don't tell
.engine-settings-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 5px;
    color: var(--ui-label-text);
    font-size: 13px;
    font-weight: 700;
}

// Cut short before it pushes the name or the button out
.engine-settings-title {
    min-width: 0;
    overflow: hidden;
    letter-spacing: 0.05em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
}

.engine-settings-speed-name {
    flex: none;
    color: var(--ui-contrast-text);
    white-space: nowrap;
}

.engine-settings-speeds {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
}

// Four buttons side by side, the one chosen marked by the accent line
.engine-settings-speed {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    height: 28px;
    border: solid 1px var(--ui-control-border);
    background: var(--ui-control-bg);
    color: var(--ui-contrast-text);
    font-size: 20px;
    cursor: pointer;

    &:hover {
        background: var(--ui-menu-hover-bg);
    }

    &.selected {
        border-color: var(--ui-accent-line);
        background: var(--ui-menu-hover-bg);
    }
}

// Tight rows, the labels cut short rather than pushing the switch out of the box ( their full
// text is the tooltip )
.engine-settings-switches {
    display: flex;
    flex-direction: column;
    padding-top: 4px;
    border-top: solid 1px var(--ui-border);

    // A bigger switch and one more pixel of font than the menus
    --switch-track-width: 38px;
    --switch-track-height: 20px;
    --switch-thumb-size: 12px;

    .switch-toggle {
        gap: 8px;
        padding: 2px 5px;
        font-size: 13px;
    }

    :deep(.switch-toggle-label) {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
}
</style>
