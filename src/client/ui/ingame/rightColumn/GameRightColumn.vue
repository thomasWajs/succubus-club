<template>
    <div
        id="GameRightColumn"
        :style="{ width: `${layout.rightColumnWidth}px` }"
    >
        <ResizeHandle
            orientation="vertical"
            @resize="onWidthResize"
            @reset="resetLayout"
        />

        <!-- The resize handle sits on the close-up's bottom edge -->
        <div class="close-up-zone">
            <RightColumnCardCloseUp />

            <ResizeHandle
                orientation="horizontal"
                :style="{ top: '100%' }"
                @resize="onHeightResize"
                @reset="resetLayout"
            />
        </div>

        <RightColumnInfoTabs />
    </div>
</template>

<script setup lang="ts">
import RightColumnCardCloseUp from '@/client/ui/ingame/rightColumn/RightColumnCardCloseUp.vue'
import RightColumnInfoTabs from '@/client/ui/ingame/rightColumn/RightColumnInfoTabs.vue'
import ResizeHandle from '@/client/ui/ingame/rightColumn/ResizeHandle.vue'
import {
    layout,
    resetLayout,
    setCloseUpHeight,
    setRightColumnWidth,
} from '@/client/game/display.ts'

// The vertical handle sits on the column's left edge : dragging left (negative
// delta) widens the column, dragging right narrows it.
function onWidthResize(delta: number) {
    setRightColumnWidth(layout.rightColumnWidth - delta)
}

// The horizontal handle sits at the bottom of the close-up zone : dragging down
// (positive delta) grows the zone, dragging up shrinks it.
function onHeightResize(delta: number) {
    setCloseUpHeight(layout.closeUpHeight + delta)
}
</script>

<style lang="scss" scoped>
#GameRightColumn {
    // The width is set inline from the resizable layout state. box-sizing is
    // border-box so that width includes the 4px border, matching display.actualWidth.
    box-sizing: border-box;
    // The sibling play area (#PhavuerGame) has width:100% (a full-width flex
    // basis), so without this the flex row shrinks the column below its set
    // width. Previously the column's min-content floor came from the removed
    // fixed-size .card-close-up ; now we pin it explicitly.
    flex-shrink: 0;
    height: 100vh;

    // Light theme : one gradient across the whole column, under its bars and tab contents.
    // The dark theme keeps one flat surface
    background-color: var(--ui-column-bg);
    background-image: linear-gradient(
        150deg,
        $right-column-gradient-top,
        $right-column-gradient-bottom
    );
    @include dark-ui {
        background-image: none;
    }
    border-left: solid 4px var(--ui-column-border);
    display: flex;
    flex-direction: column;
    position: relative;
}

.close-up-zone {
    flex-shrink: 0;
    position: relative;
}
</style>
