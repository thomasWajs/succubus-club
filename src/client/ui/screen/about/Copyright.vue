<template>
    <div class="about-panel">
        <h1>{{ t('about.copyright.title') }}</h1>
        <I18nT
            keypath="about.copyright.license"
            scope="global"
            tag="p"
        >
            <template #license>
                <a
                    href="https://opensource.org/license/mit"
                    target="_blank"
                    >{{ t('about.copyright.mitLicensed') }}</a
                >
            </template>
            <template #years>2025-{{ new Date().getFullYear() }}</template>
        </I18nT>
        <I18nT
            keypath="about.copyright.paradox"
            scope="global"
            tag="p"
        >
            <template #site>
                <a
                    href="https://worldofdarkness.com"
                    target="_blank"
                    >worldofdarkness.com</a
                >
            </template>
        </I18nT>
        <p>{{ t('about.copyright.notAffiliated') }}</p>
        <I18nT
            keypath="about.copyright.icons"
            scope="global"
            tag="p"
        >
            <template #source>
                <a
                    href="https://game-icons.net"
                    target="_blank"
                    >game-icons.net</a
                >
            </template>
            <template #license>
                <a
                    href="https://creativecommons.org/licenses/by/3.0/"
                    target="_blank"
                    >CC BY 3.0</a
                >
            </template>
        </I18nT>
        <p>
            <a
                href="https://www.paradoxinteractive.com/games/world-of-darkness/community/dark-pack-agreement"
                target="_blank"
            >
                <img
                    src="/assets/darkpackLogo.png"
                    :alt="t('mainMenu.darkPackLogo')"
                />
            </a>
        </p>
    </div>
</template>

<script setup lang="ts">
import { I18nT } from 'vue-i18n'
import { t } from '@/client/i18n/index.ts'
</script>
