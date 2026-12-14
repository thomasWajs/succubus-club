<template>
    <div class="engine-buttons">
        <slot />
    </div>
</template>

<script setup lang="ts">
/**
 * The buttons of a decision of the engine ( EngineButton ), in the room of their container : it
 * is the container's width that is fixed, not the buttons'.
 *
 * Each button is as wide as its text, up to half the row ( a lone one, the row ) : two long ones
 * stand side by side, on two lines each, the short ones share a row, the rest wraps over more rows.
 * Nothing changes size under the pointer : what is cut is shown whole in a box beside the button.
 */
</script>

<style lang="scss">
.engine-buttons {
    align-self: stretch;
    box-sizing: border-box;
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;

    > .engine-button {
        flex: 0 1 auto;
        // The gap is shared between the two of a row
        max-width: calc(50% - 3px);

        &:only-child {
            max-width: 100%;
        }
    }
}
</style>
