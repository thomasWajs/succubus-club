<template>
    <svg class="discipline-icon">
        <use :href="`#${id}`" />
    </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Discipline, DisciplineLevel } from '@/shared/const/model.ts'
import { disciplineSpriteId } from '@/shared/disciplineIcons.ts'

const props = defineProps<{
    discipline: Discipline
    level: DisciplineLevel
}>()

const id = computed(() => disciplineSpriteId(props.discipline, props.level))
</script>

<style lang="scss">
.discipline-icon {
    // The discipline icons are square ; pinning width to height avoids the
    // large default width an inline <svg> takes when width is left auto.
    height: 1.1em;
    width: 1.1em;
    vertical-align: middle;

    // Outline of the tile ( square or diamond ), painted under the fill so only
    // its outer half shows. The sprite strokes nothing but the tile, and lets it
    // overflow its viewBox ( see generate_resource_files.py ). The width is in
    // viewBox units ( about 300 across ), so 20 is roughly one pixel on screen.
    stroke: var(--ui-discipline-outline);
    stroke-width: 20px;
    paint-order: stroke;
    overflow: visible;
}
</style>
