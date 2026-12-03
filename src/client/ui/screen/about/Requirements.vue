<template>
    <div class="about-panel">
        <h1>{{ t('about.requirements.title') }}</h1>

        <h2>{{ t('about.requirements.system') }}</h2>
        <p>{{ t('about.requirements.desktopOnly') }}<br /></p>

        <div>
            <ul class="blood-list">
                <li>
                    <strong>{{ t('about.requirements.screen') }}</strong>
                    {{ t('about.requirements.screenValue') }}
                </li>
                <li>
                    <strong>{{ t('about.requirements.internet') }}</strong>
                    {{ t('about.requirements.internetValue') }}
                </li>
            </ul>
        </div>

        <h2>{{ t('about.requirements.browser') }}</h2>
        <p>{{ t('about.requirements.modernBrowser') }}<br /></p>

        <div>
            <ul class="blood-list">
                <li>
                    <strong>{{ t('about.requirements.modernWeb') }}</strong>
                </li>
                <li>
                    <strong>{{ t('about.requirements.webgl') }}</strong>
                    {{ t('about.requirements.webglValue') }}
                </li>
                <li>
                    <strong>{{ t('about.requirements.indexedDb') }}</strong>
                    {{ t('about.requirements.indexedDbValue') }}
                </li>
                <li>
                    <strong>{{ t('about.requirements.cryptography') }}</strong>
                    {{ t('about.requirements.cryptographyValue') }}
                </li>
                <li>
                    <strong>{{ t('about.requirements.webAssembly') }}</strong>
                    {{ t('about.requirements.webAssemblyValue') }}
                </li>
            </ul>

            <p>{{ t('about.requirements.anyBrowser') }}</p>
        </div>

        <h2>{{ t('about.requirements.performance') }}</h2>
        <div>
            <ul class="blood-list">
                <li>{{ t('about.requirements.hardwareAcceleration') }}</li>
                <li>{{ t('about.requirements.closeTabs') }}</li>
            </ul>
        </div>
    </div>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
</script>
