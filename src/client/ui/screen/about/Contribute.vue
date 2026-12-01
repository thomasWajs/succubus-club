<template>
    <div class="about-panel">
        <h1>{{ t('about.contribute.title') }}</h1>
        <I18nT
            keypath="about.contribute.sourceCode"
            scope="global"
            tag="p"
        >
            <template #label>
                <strong>{{ t('about.contribute.sourceCodeLabel') }}</strong>
            </template>
            <template #link>
                <a
                    href="https://github.com/thomasWajs/succubus-club/"
                    target="_blank"
                >
                    GitHub
                </a>
            </template>
        </I18nT>

        <I18nT
            keypath="about.contribute.bugReports"
            scope="global"
            tag="p"
        >
            <template #label>
                <strong>{{ t('about.contribute.bugReportsLabel') }}</strong>
            </template>
            <template #link>
                <a
                    href="https://github.com/thomasWajs/succubus-club/issues/"
                    target="_blank"
                >
                    {{ t('about.contribute.githubIssues') }}
                </a>
            </template>
        </I18nT>

        <I18nT
            keypath="about.contribute.featureRequests"
            scope="global"
            tag="p"
        >
            <template #label>
                <strong>{{ t('about.contribute.featureRequestsLabel') }}</strong>
            </template>
            <template #link>
                <a
                    href="https://github.com/thomasWajs/succubus-club/discussions"
                    target="_blank"
                >
                    {{ t('about.contribute.githubDiscussion') }}
                </a>
            </template>
        </I18nT>

        <I18nT
            keypath="about.contribute.chat"
            scope="global"
            tag="p"
        >
            <template #label>
                <strong>{{ t('about.contribute.chatLabel') }}</strong>
            </template>
            <template #link>
                <a
                    href="https://discord.com/users/502548674547810366"
                    target="_blank"
                >
                    {{ t('about.contribute.discord') }}
                </a>
            </template>
        </I18nT>

        <h1>{{ t('about.contribute.donations') }}</h1>

        <p>{{ t('about.contribute.donationsIntro') }}</p>

        <p>{{ t('about.contribute.donationsUse') }}</p>

        <p>
            {{ t('about.contribute.githubSponsor') }}&nbsp;<a
                href="https://github.com/sponsors/thomasWajs"
                target="_blank"
                >github.com/sponsors/thomasWajs</a
            ><br />
            Patreon:&nbsp;<a
                href="https://patreon.com/thomasWajs"
                target="_blank"
                >patreon.com/thomasWajs</a
            ><br />

            Paypal:&nbsp;
            <a
                href="https://paypal.me/thomasWajs"
                target="_blank"
                >paypal.com/paypalme/thomasWajs</a
            >
        </p>

        <h1>{{ t('about.contribute.backers') }}</h1>
        <p>{{ t('about.contribute.backersThanks') }}</p>
        <ul class="blood-list">
            <li>Juan Carlos Eruntalon</li>
            <li>tryptych</li>
            <li>Diego Farras</li>
        </ul>

        <h1>{{ t('about.contribute.testers') }}</h1>
        <I18nT
            keypath="about.contribute.firstTesters"
            scope="global"
            tag="p"
        >
            <template #names>
                <strong>Braf & Shaz</strong>
            </template>
        </I18nT>

        <p>{{ t('about.contribute.crashTest') }}</p>
        <ul class="blood-list">
            <li>Doman</li>
            <li>Jim</li>
            <li>Kuli</li>
            <li>Ramirez</li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { I18nT } from 'vue-i18n'
import { t } from '@/client/i18n/index.ts'
</script>
