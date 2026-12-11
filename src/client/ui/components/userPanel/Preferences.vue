<template>
    <div class="preferences">
        <div>
            <template
                v-for="group in checkboxGroups"
                :key="group.titleId ?? ''"
            >
                <div
                    v-if="group.titleId"
                    class="preference-separator"
                >
                    <span>{{ t(group.titleId) }}</span>
                </div>

                <div>
                    <div
                        v-for="preference in group.preferences"
                        :key="preference.key"
                        class="preference"
                    >
                        <label class="checkbox-label">
                            <input
                                v-model="preference.value.value"
                                type="checkbox"
                            />
                            <span class="input-label preference-label">{{
                                t(preference.labelId)
                            }}</span>
                            <span
                                v-if="savedFeedbacks[preference.key]"
                                class="save-feedback success"
                            >
                                {{ t('common.saved') }}
                            </span>
                        </label>
                    </div>
                </div>
            </template>
        </div>

        <div class="select-preferences">
            <div
                v-for="preference in selectPreferences"
                :key="preference.key"
                class="select-preference"
            >
                <div class="label-container">
                    <div class="input-label preference-label">
                        {{ t(preference.labelId) }}
                    </div>
                    <div
                        v-if="savedFeedbacks[preference.key]"
                        class="save-feedback success"
                    >
                        {{ t('common.saved') }}
                    </div>
                </div>

                <select
                    v-model="preference.value.value"
                    class="preference-select"
                >
                    <option
                        v-for="option in preference.options"
                        :key="option.value"
                        :value="option.value"
                    >
                        {{ optionText(option) }}
                    </option>
                </select>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCoreStore } from '@/client/store/core.ts'
import { UserPreferences, WorldAlignment } from '@/client/gateway/db.ts'
import {
    setUiThemeChoice,
    UI_THEME_CHOICES,
    UiThemeChoice,
    uiThemeChoice,
} from '@/client/gateway/uiTheme.ts'
import { t } from '@/client/i18n/index.ts'
import { UI_LANGUAGES, type UiLanguage } from '@/client/i18n/languages.ts'
import { setUiLanguage, uiLanguage } from '@/client/i18n/uiLanguage.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'

const core = useCoreStore()

/** Save Feedbacks **/

const savedFeedbacks = ref<Record<string, boolean>>({})

function showSaveFeedback(name: string) {
    savedFeedbacks.value[name] = true
    setTimeout(() => {
        savedFeedbacks.value[name] = false
    }, 2000)
}

/** Preferences **/

type PreferenceKey = keyof Omit<UserPreferences, 'keyBindings'>

interface BasePreference {
    /** Not always a profile preference key: see the in-game theme, which is stored apart */
    key: string
    labelId: I18NMessageId
}

interface CheckboxPreference extends BasePreference {
    value: ReturnType<typeof computed<boolean>>
}

/** A choice is either a message of the catalog, or a text that is the same in every language */
interface SelectOption {
    value: string
    labelId?: I18NMessageId
    text?: string
}

interface SelectPreference extends BasePreference {
    options: SelectOption[]
    value: ReturnType<typeof computed<string>>
}

function optionText(option: SelectOption): string {
    return option.labelId ? t(option.labelId) : (option.text ?? option.value)
}

function createCheckboxPreference(
    key: PreferenceKey,
    labelId: I18NMessageId,
    defaultOn = true,
): CheckboxPreference {
    return {
        key,
        labelId,
        value: computed({
            get: () => (core.userProfile.preferences[key] ?? (defaultOn ? 1 : 0)) === 1,
            set: async (value: boolean) => {
                core.userProfile.preferences[key] = (value ? 1 : 0) as any
                await core.userProfile.save()
                showSaveFeedback(key)
            },
        }),
    }
}

function createSelectPreference(
    key: PreferenceKey,
    labelId: I18NMessageId,
    options: SelectOption[],
): SelectPreference {
    return {
        key,
        labelId,
        options,
        value: computed({
            get: () => (core.userProfile.preferences[key] as string) ?? options[0].value,
            set: async (value: string) => {
                core.userProfile.preferences[key] = value as any
                await core.userProfile.save()
                showSaveFeedback(key)
            },
        }),
    }
}

// The in-game theme is persisted in the settings table, not in the user profile
const uiThemePreference: SelectPreference = {
    key: 'uiTheme',
    labelId: 'preferences.uiTheme',
    options: UI_THEME_CHOICES,
    value: computed({
        get: () => uiThemeChoice.value,
        set: async (value: string) => {
            await setUiThemeChoice(value as UiThemeChoice)
            showSaveFeedback('uiTheme')
        },
    }),
}

// Like the theme, the language is persisted in the settings table. It is offered once at least
// two languages are complete.
const uiLanguagePreference: SelectPreference = {
    key: 'uiLanguage',
    labelId: 'preferences.language',
    options: UI_LANGUAGES.map(language => ({
        value: language.code,
        text: language.name,
    })),
    value: computed({
        get: () => uiLanguage.value,
        set: async (value: string) => {
            await setUiLanguage(value as UiLanguage)
            showSaveFeedback('uiLanguage')
        },
    }),
}

/** Left column. A group with a title is set apart by a separator. */
const checkboxGroups: Array<{ titleId?: I18NMessageId; preferences: CheckboxPreference[] }> = [
    {
        preferences: [
            createCheckboxPreference('actionDeclaration', 'preferences.actionDeclaration'),
            createCheckboxPreference('usageEditor', 'preferences.usageEditor'),
            createCheckboxPreference('alignmentGuides', 'preferences.alignmentGuides'),
            createCheckboxPreference('cardGrouping', 'preferences.cardGrouping'),
            createCheckboxPreference('snapToGrid', 'preferences.snapToGrid'),
            createCheckboxPreference('glowInHand', 'preferences.glowInHand'),
            createCheckboxPreference('glowInPlay', 'preferences.glowInPlay'),
            createCheckboxPreference('turnNotification', 'preferences.turnNotification'),
            createCheckboxPreference('showBleedTarget', 'preferences.showBleedTarget'),
        ],
    },
    {
        titleId: 'userPanel.experimental',
        preferences: [
            createCheckboxPreference(
                'automaticCostPayment',
                'preferences.automaticCostPayment',
                false,
            ),
            createCheckboxPreference('autoReplaceCards', 'preferences.autoReplaceCards', false),
        ],
    },
]

/** Right column */
const selectPreferences: SelectPreference[] = [
    ...(UI_LANGUAGES.length > 1 ? [uiLanguagePreference] : []),
    uiThemePreference,
    createSelectPreference('worldAlignment', 'preferences.worldAlignment', [
        { value: WorldAlignment.Center, labelId: 'preferences.alignment.center' },
        { value: WorldAlignment.TopRight, labelId: 'preferences.alignment.topRight' },
    ]),
]
</script>

<style lang="scss" scoped>
// Checkboxes on the left, dropdowns on the right
.preferences {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 250px;
    align-items: start;
    gap: 3rem;
}

.preference {
    padding-bottom: 20px;
    margin-bottom: 20px;
    border-bottom: 1px solid $bone-grey;

    &:last-child {
        border-bottom: 0;
    }
}

.select-preferences {
    display: flex;
    flex-direction: column;
    gap: 2rem;
}

// Against the right edge of the tab
.select-preference {
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    // The feedback shows on the left of the title, without moving it
    .label-container {
        flex-direction: row-reverse;
    }
}

.preference-separator {
    @include titled-separator($warm-coral);
    margin-bottom: 20px;
}

.preference-select {
    width: 170px;
}
</style>
