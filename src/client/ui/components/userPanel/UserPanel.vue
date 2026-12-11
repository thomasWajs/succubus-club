<template>
    <TopPanel
        :isOpen="bus.isUserProfilePanelOpen"
        @open="onOpen"
        @close="bus.isUserProfilePanelOpen = false"
    >
        <template #title> {{ t('userPanel.title') }} </template>

        <div class="user-panel-content">
            <div class="tabs-section">
                <div class="tab-buttons">
                    <button
                        v-for="tab in tabs"
                        :key="tab.id"
                        :class="['tab-btn', { active: activeTab === tab.id }]"
                        @click="activeTab = tab.id"
                    >
                        {{ t(tab.titleId) }}
                    </button>
                </div>
            </div>

            <div class="tab-content-section">
                <UserProfile v-if="activeTab === 'userProfile'" />
                <Preferences v-if="activeTab === 'preferences'" />
                <KeyBindings v-if="activeTab === 'keyBindings'" />
                <TabletopBackground v-if="activeTab === 'tabletopBackground'" />
            </div>
        </div>
    </TopPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import TopPanel from '@/client/ui/components/TopPanel.vue'
import UserProfile from '@/client/ui/components/userPanel/UserProfile.vue'
import Preferences from '@/client/ui/components/userPanel/Preferences.vue'
import KeyBindings from '@/client/ui/components/userPanel/KeyBindings.vue'
import TabletopBackground from '@/client/ui/components/userPanel/TabletopBackground.vue'
import { useBusStore } from '@/client/store/bus.ts'
import { t } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'

const bus = useBusStore()

const activeTab = ref('userProfile')

function onOpen() {
    activeTab.value = bus.userPanelInitialTab
    bus.userPanelInitialTab = 'userProfile'
}

const tabs: Array<{ id: string; titleId: I18NMessageId }> = [
    { id: 'userProfile', titleId: 'userPanel.tabs.userProfile' },
    { id: 'preferences', titleId: 'userPanel.tabs.preferences' },
    { id: 'keyBindings', titleId: 'userPanel.tabs.keyBindings' },
    { id: 'tabletopBackground', titleId: 'userPanel.tabs.tabletopBackground' },
]
</script>

<style lang="scss" scoped>
$max-width: 1200px;

.user-panel-content {
    display: grid;
    grid-template-columns: 280px 1fr;
    gap: 2rem;
    max-width: $max-width;
    margin: 0 auto;
}
</style>
