<template>
    <TopBar />

    <div class="join-room-container main-content">
        <RoomJoin
            :roomRef="roomRef"
            @joined="onJoined"
        />
    </div>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import TopBar from '@/client/ui/components/TopBar.vue'
import RoomJoin from '@/client/ui/components/RoomJoin.vue'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import { ROUTES } from '@/client/ui/router.ts'

const route = useRoute()
const router = useRouter()
const multiplayer = useMultiplayerStore()

const roomRef = String(route.params.roomRef)

// Replace : going back from the room must not land on this screen and join again
function onJoined() {
    const roomId = multiplayer.currentGameRoomId
    if (roomId) {
        router.replace({ name: ROUTES.GameRoom, params: { roomId } })
    }
}
</script>

<style lang="scss" scoped>
.join-room-container {
    background: black;
    // Keeps the box's top margin inside, instead of merging with the topbar offset
    display: flow-root;
}
</style>
