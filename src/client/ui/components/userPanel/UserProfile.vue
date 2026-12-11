<template>
    <div class="user-profile">
        <div class="avatar-section">
            <UserAvatar
                :avatar="core.userProfile.avatar"
                :playerName="core.userProfile.playerName"
                width="120px"
                height="120px"
                fontSize="16px"
                :canEdit="true"
                @click="triggerFileUpload"
            />

            <!-- Hidden file input -->
            <input
                ref="fileInput"
                type="file"
                accept="image/*"
                style="display: none"
                @change="handleFileUpload"
            />
        </div>

        <div class="label-container">
            <div class="input-label">{{ t('userPanel.username') }}</div>
            <div
                v-if="savedPlayerName"
                class="save-feedback success"
            >
                {{ t('common.saved') }}
            </div>
        </div>
        <div class="username-input-container">
            <input
                class="username-input"
                :value="core.userProfile.playerName"
                @input="updatePlayerName"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useCoreStore } from '@/client/store/core.ts'
import UserAvatar from '@/client/ui/components/UserAvatar.vue'
import { storeAvatar } from '@/client/gateway/user.ts'
import { DbUserProfile } from '@/client/gateway/db.ts'
import { t } from '@/client/i18n/index.ts'

const core = useCoreStore()

const savedPlayerName = ref(false)

function updatePlayerName(event: Event) {
    const target = event.target as HTMLInputElement
    core.userProfile.playerName = target.value
    core.userProfile.save()
    savedPlayerName.value = true
    setTimeout(() => {
        savedPlayerName.value = false
    }, 2000)
}

const fileInput = ref<HTMLInputElement | null>(null)

function triggerFileUpload() {
    fileInput.value?.click()
}

function handleFileUpload(event: Event) {
    const target = event.target as HTMLInputElement
    const file = target.files?.[0]

    if (file) {
        const reader = new FileReader()
        reader.onload = e => {
            const img = new Image()
            img.onload = async () => {
                // Create canvas to resize the image
                const canvas = document.createElement('canvas')
                const ctx = canvas.getContext('2d')

                if (ctx) {
                    // Set canvas size to 120x120
                    canvas.width = 120
                    canvas.height = 120

                    // Draw and resize image to fit 120x120 (cover behavior)
                    const { sx, sy, sw, sh } = calculateCropDimensions(
                        img.width,
                        img.height,
                        120,
                        120,
                    )
                    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 120, 120)

                    // Convert to data URL with good quality
                    core.userProfile.avatar = canvas.toDataURL('image/jpeg', 0.85)
                    await core.userProfile.save()
                    await storeAvatar(core.userProfile as DbUserProfile)
                }
            }
            img.src = e.target?.result as string
        }
        reader.readAsDataURL(file)
    }
}

// Helper function to calculate crop dimensions for object-fit: cover behavior
function calculateCropDimensions(
    imgWidth: number,
    imgHeight: number,
    targetWidth: number,
    targetHeight: number,
) {
    const imgAspect = imgWidth / imgHeight
    const targetAspect = targetWidth / targetHeight

    let sx = 0,
        sy = 0,
        sw = imgWidth,
        sh = imgHeight

    if (imgAspect > targetAspect) {
        // Image is wider than target - crop sides
        sw = imgHeight * targetAspect
        sx = (imgWidth - sw) / 2
    } else {
        // Image is taller than target - crop top/bottom
        sh = imgWidth / targetAspect
        sy = (imgHeight - sh) / 2
    }

    return { sx, sy, sw, sh }
}
</script>

<style lang="scss" scoped>
.avatar-section {
    display: flex;
    justify-content: center;
    margin-bottom: 24px;
}

.username-input-container {
    width: 100%;
    position: relative;
    display: inline-block;
    box-sizing: border-box;
}

.username-input {
    @include input-base;
    width: 100%;
    box-sizing: border-box;
}
</style>
