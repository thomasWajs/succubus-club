<template>
    <div class="key-binding-list">
        <div class="key-binding-header">
            <span>{{ t('userPanel.keyBindings.default') }}</span>
            <span>{{ t('userPanel.keyBindings.custom') }}</span>
        </div>

        <template
            v-for="group in groups"
            :key="group.group"
        >
            <div
                v-if="group.keyBindings.length"
                class="key-binding-separator"
            >
                <span>{{ t(group.titleId) }}</span>
            </div>

            <div
                v-for="keyBinding in group.keyBindings"
                :key="keyBinding.name"
                class="key-binding-item"
            >
                <div class="key-binding-label">
                    {{ keyBinding.label?.() }}
                </div>

                <div class="key-binding-key">
                    <kbd>{{ keyBinding.defaultRepr }}</kbd>
                    <input
                        class="input-field"
                        :value="
                            core.userProfile.preferences.keyBindings?.[keyBinding.name]?.repr ?? ''
                        "
                        maxlength="1"
                        @keydown="handleShortcutKeydown($event, keyBinding.name)"
                        @paste.prevent
                    />
                </div>

                <span class="feedback-wrapper">
                    <span
                        v-if="conflictingKeyBindings[keyBinding.name]"
                        class="save-feedback alert"
                    >
                        {{ t('common.conflict') }}
                    </span>

                    <span
                        v-if="savedFeedbacks[keyBinding.name]"
                        class="save-feedback success"
                    >
                        {{ t('common.saved') }}
                    </span>
                </span>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCoreStore } from '@/client/store/core.ts'
import {
    type Command,
    type CommandGroup,
    updateCommands,
    useCommands,
} from '@/client/game/composables/useCommands.ts'
import { setupKeyboardHandlers } from '@/client/game/input.ts'
import { t } from '@/client/i18n/index.ts'
import type { I18NMessageId } from '@/shared/i18n/message.ts'

const core = useCoreStore()
const commands = useCommands()

const assignableKeyBindings = computed(() => {
    return Object.values(commands).filter(
        command => command.label && command.keyCodes && command.keyCodes.length > 0,
    )
})

// In the order of the panel. Each one is set apart by a titled separator.
const GROUP_TITLES: Record<CommandGroup, I18NMessageId> = {
    turn: 'userPanel.keyBindings.groups.turn',
    game: 'userPanel.keyBindings.groups.game',
    table: 'userPanel.keyBindings.groups.table',
    engine: 'userPanel.keyBindings.groups.engine',
}

const groups = computed(() =>
    (Object.keys(GROUP_TITLES) as CommandGroup[]).map(group => ({
        group,
        titleId: GROUP_TITLES[group],
        keyBindings: assignableKeyBindings.value.filter(command => command.group === group),
    })),
)

/** Conflicts **/

// Track conflicting key bindings
const conflictingKeyBindings = computed(() => {
    const conflicts: Record<string, boolean> = {}
    const keyBindings = core.userProfile.preferences.keyBindings ?? {}

    // Create a map of key representations to commands
    const keyToCommands: Record<string, Command[]> = {}

    // Check all assignable key bindings
    assignableKeyBindings.value.forEach(command => {
        // Use custom binding if exists, otherwise use default
        const customBinding = keyBindings[command.name]
        const key = customBinding ? customBinding.repr.toUpperCase() : command.repr.toUpperCase()

        if (!keyToCommands[key]) {
            keyToCommands[key] = []
        }
        keyToCommands[key].push(command)
    })

    // Mark commands that have conflicts. A command that only exists in a rules engine game never
    // runs along the free table commands : it only conflicts with the commands the engine uses.
    Object.values(keyToCommands).forEach(sameKey => {
        for (const command of sameKey) {
            const conflicting = sameKey.some(
                other =>
                    other !== command &&
                    ((command.group !== 'engine' && other.group !== 'engine') ||
                        (other.usedInEngine && command.usedInEngine)),
            )
            if (conflicting) {
                conflicts[command.name] = true
            }
        }
    })

    return conflicts
})

/** Editing **/

const savedFeedbacks = ref<Record<string, boolean>>({})

function showSaveFeedback(name: string) {
    savedFeedbacks.value[name] = true
    setTimeout(() => {
        savedFeedbacks.value[name] = false
    }, 2000)
}

async function handleShortcutKeydown(event: KeyboardEvent, keyBindingName: string) {
    event.preventDefault()

    // Get the key that was pressed
    const key = event.key

    // Ignore modifier keys
    if (['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Escape'].includes(key)) {
        return
    }

    // keyBindings should always be initialized by useCommands()
    const keyBindings = core.userProfile.preferences.keyBindings ?? {}

    // Handle backspace to remove the shortcut
    if (key === 'Backspace' || key == 'Delete') {
        delete keyBindings[keyBindingName]
    } else {
        keyBindings[keyBindingName] = {
            keyCode: event.keyCode,
            // Store the new key in uppercase
            repr: key.toUpperCase(),
        }
    }

    await core.userProfile.save()
    updateCommands()
    // update phaser key listeners if the game is started
    if (core.gameIsReady) {
        const scene = core.phaserGame.scene.getScene('Tabletop')
        if (scene) {
            setupKeyboardHandlers(scene)
        }
    }
    showSaveFeedback(keyBindingName)
}
</script>

<style lang="scss" scoped>
.key-binding-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-width: 500px;
    margin: auto;
}

.key-binding-header {
    text-align: right;
    padding: 0.5rem 0.35rem;

    span:last-child {
        margin-left: 30px;
    }
}

// The title of a group of commands
.key-binding-separator {
    @include titled-separator($bone-grey);
    margin-top: 1rem;
    margin-bottom: 0.5rem;
}

.key-binding-item {
    @include list-item;
    padding: 0.5rem;
    position: relative;
    display: flex;
    align-items: center;
}

.key-binding-key {
    kbd {
        font-size: 20px;
    }

    input {
        @include input-base;
        font-size: 18px;
        padding: 0.25rem;
        width: 40px;
        text-transform: uppercase;
        text-align: center;
        margin-left: 50px;
    }
}

.feedback-wrapper {
    position: absolute;
    left: 100%;
    margin-left: 12px;
    display: flex;
    flex-direction: row;
    gap: 8px;
    align-items: center;
}
</style>
