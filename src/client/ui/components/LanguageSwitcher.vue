<template>
    <div
        v-if="UI_LANGUAGES.length > 1"
        ref="containerEl"
        class="language-switcher"
        @keydown.esc="close"
    >
        <button
            class="language-trigger"
            :title="t('language.switcherTitle')"
            :aria-label="`${t('language.switcherTitle')} : ${currentLanguage?.name}`"
            :aria-expanded="isOpen"
            @click="isOpen = !isOpen"
        >
            <img
                v-if="currentLanguage"
                class="language-flag"
                :src="flagUrl(currentLanguage.code)"
                alt=""
            />
            <span class="language-code">{{ currentLanguage?.code }}</span>
        </button>

        <div
            v-if="isOpen"
            class="language-box"
            role="group"
            :aria-label="t('language.switcherTitle')"
        >
            <button
                v-for="language in UI_LANGUAGES"
                :key="language.code"
                class="language-option"
                :class="{ active: language.code === uiLanguage }"
                :aria-pressed="language.code === uiLanguage"
                :lang="language.code"
                @click="pick(language.code)"
            >
                <img
                    class="language-flag"
                    :src="flagUrl(language.code)"
                    alt=""
                />
                <span>{{ language.name }}</span>
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { UI_LANGUAGES, type UiLanguage } from '@/client/i18n/languages.ts'
import { setUiLanguage, uiLanguage } from '@/client/i18n/uiLanguage.ts'
import { flagUrl } from '@/client/resources/flags.ts'
import { useClickOutside } from '@/client/ui/composables/clickOutside.ts'

const isOpen = ref(false)
const containerEl = ref<HTMLElement>()

const currentLanguage = computed(() =>
    UI_LANGUAGES.find(language => language.code === uiLanguage.value),
)

function close() {
    isOpen.value = false
}

function pick(language: UiLanguage) {
    close()
    setUiLanguage(language)
}

useClickOutside(containerEl, close)
</script>

<style lang="scss" scoped>
.language-switcher {
    position: relative;
}

.language-trigger,
.language-option {
    display: flex;
    align-items: center;
    border: 0;
    background: none;
    color: $silver-grey;
    // Same text as the other entries of the top bar
    font: inherit;
    font-size: 1.1rem;
    white-space: nowrap;
    cursor: pointer;
}

.language-trigger {
    gap: 0.35rem;
    padding: 0.5rem 0;

    &:hover {
        filter: brightness(125%);
    }
}

.language-flag {
    // The flags are drawn 3:2, the width follows the text size
    width: 1.5em;
    height: 1em;
    border: 1px solid rgba($silver-grey, 0.4);
    box-sizing: content-box;
}

.language-code {
    text-transform: uppercase;
}

.language-box {
    position: absolute;
    top: 100%;
    right: 0;
    display: flex;
    flex-direction: column;
    min-width: 100%;
    background: $shadow-grey;
    border: 1px solid $bone-grey;
}

.language-option {
    gap: 0.6rem;
    padding: 0.6rem 1rem;

    &:hover {
        background: rgba($bone-grey, 0.65);
    }

    &.active {
        background: rgba($shadow-purple, 0.5);
        color: $pearl-grey;
    }
}
</style>
