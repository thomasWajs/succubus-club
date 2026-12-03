<template>
    <div class="about-panel">
        <h1>{{ t('about.whatIsThis.title') }}</h1>
        <p>{{ t('about.whatIsThis.platform') }}</p>
        <p>{{ t('about.whatIsThis.fanMade') }}</p>

        <p>{{ t('about.whatIsThis.noAccounts') }}</p>

        <p>{{ t('about.whatIsThis.modes') }}</p>
        <ul class="blood-list">
            <li>{{ t('about.whatIsThis.directMode') }}</li>
            <li>{{ t('about.whatIsThis.scsMode') }}</li>
        </ul>

        <p class="inline-message">{{ t('about.whatIsThis.tournament') }}</p>
    </div>
</template>

<script setup lang="ts">
import { t } from '@/client/i18n/index.ts'
</script>
