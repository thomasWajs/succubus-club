<template>
    <TopBar />

    <div class="game-room-container main-content">
        <div class="game-room-content">
            <!-- A page refresh : rejoin the room without leaving its URL -->
            <RoomJoin
                v-if="isRejoining"
                :roomRef="roomId"
                @joined="isRejoining = false"
            />
            <CurrentRoom v-else />
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import TopBar from '@/client/ui/components/TopBar.vue'
import CurrentRoom from '@/client/ui/components/CurrentRoom.vue'
import RoomJoin from '@/client/ui/components/RoomJoin.vue'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'

const route = useRoute()
const multiplayer = useMultiplayerStore()

const roomId = String(route.params.roomId)
// Only decided on arrival : leaving the room later must not trigger a rejoin
const isRejoining = ref(multiplayer.currentGameRoomId !== roomId)
</script>

<style lang="scss" scoped>
.game-room-container {
    background: black;
}

.game-room-content {
    @include screen-page;
    display: flex;
    flex-direction: column;
    height: calc(100vh - $topbar-height - 4rem);
    min-height: unset;
    overflow: hidden;
}
</style>
