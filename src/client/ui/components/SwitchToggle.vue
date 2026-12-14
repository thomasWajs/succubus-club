<template>
    <button
        class="switch-toggle"
        :class="{ on: modelValue }"
        type="button"
        role="switch"
        :aria-checked="modelValue"
        @click="emit('update:modelValue', !modelValue)"
    >
        <span class="switch-toggle-label"><slot /></span>
        <span class="switch-toggle-track">
            <span class="switch-toggle-thumb" />
        </span>
    </button>
</template>

<script setup lang="ts">
/**
 * An on / off switch with its label, a row of a menu : the label on the left, the switch on the right.
 * Its hover and font are those of the rows of the menus ( `.context-menu .game-button` ). The switch
 * itself is round, as the ones people know.
 */
defineProps<{
    modelValue: boolean
}>()

const emit = defineEmits<{
    'update:modelValue': [value: boolean]
}>()
</script>

<style lang="scss" scoped>
// The size of the switch, which a parent may change ( --switch-track-width, --switch-track-height
// and --switch-thumb-size ) : the thumb keeps its gap to the track at both ends
$track-width: var(--switch-track-width, 30px);
$track-height: var(--switch-track-height, 14px);
$thumb-size: var(--switch-thumb-size, 8px);
$thumb-gap: 3px;

.switch-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    width: 100%;
    padding: 5px;
    border: none;
    background: transparent;
    color: var(--ui-contrast-text);
    font-family: $ui-font;
    font-size: 12px;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
        background: linear-gradient(
            to right,
            var(--ui-accent-line) 2px,
            var(--ui-menu-hover-bg) 2px
        );
    }
}

.switch-toggle-track {
    position: relative;
    flex: 0 0 auto;
    box-sizing: border-box;
    width: $track-width;
    height: $track-height;
    border: solid 1px var(--ui-control-border);
    // A switch is a pill, not a rectangle
    border-radius: $track-height;
    background: var(--ui-control-bg);
    transition: background-color 0.15s ease;

    .on & {
        background: var(--ui-accent-line);
    }
}

.switch-toggle-thumb {
    position: absolute;
    top: 50%;
    left: $thumb-gap;
    width: $thumb-size;
    height: $thumb-size;
    border-radius: 50%;
    background: var(--ui-contrast-text);
    transform: translateY(-50%);
    transition: left 0.15s ease;

    .on & {
        left: calc(#{$track-width} - #{$thumb-size} - #{$thumb-gap} - 2px);
    }
}
</style>
