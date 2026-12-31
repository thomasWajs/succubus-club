import { computed } from 'vue'
import { t } from '@/client/i18n/index.ts'
import { type ToggleOption } from '@/client/ui/components/ToggleSwitch.vue'

// The choices of the room settings, offered both on room creation and in the game room
export function useRoomSettingOptions() {
    const roomModeOptions = computed<ToggleOption[]>(() => [
        {
            value: 'casual',
            label: t('lobby.casual'),
            description: t('lobby.casualDescription'),
            tooltip: t('lobby.casualTooltip'),
        },
        {
            value: 'competitive',
            label: t('lobby.competitive'),
            description: t('lobby.competitiveDescription'),
            tooltip: t('lobby.competitiveTooltip'),
        },
    ])

    const tableModeOptions = computed<ToggleOption[]>(() => [
        {
            value: 'structured',
            label: t('lobby.structured'),
            description: t('lobby.structuredDescription'),
            tooltip: t('lobby.structuredTooltip'),
        },
        {
            value: 'free',
            label: t('lobby.freeFormTable'),
            description: t('lobby.freeFormDescription'),
            tooltip: t('lobby.freeFormTooltip'),
        },
    ])

    return { roomModeOptions, tableModeOptions }
}
