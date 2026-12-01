<template>
    <div class="slot-form">
        <div
            v-if="languageName"
            class="form-row"
        >
            <span class="form-label">{{ t('availability.form.language') }}</span>
            <span class="active-language">{{ languageName }}</span>
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.name') }}</span>
            <input
                v-model="playerName"
                type="text"
                class="form-input"
                :class="{ 'form-input-invalid': !canSave }"
                :placeholder="t('availability.form.namePlaceholder')"
                maxlength="60"
            />
            <span
                v-if="!canSave"
                class="name-error"
                >{{ t('availability.form.nameRequired') }}</span
            >
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.when') }}</span>
            <div class="segment">
                <button
                    class="segment-btn"
                    :class="{ 'segment-btn-active': recurrence === SlotRecurrence.Weekly }"
                    @click="recurrence = SlotRecurrence.Weekly"
                >
                    {{ t('availability.form.everyWeek') }}
                </button>
                <button
                    class="segment-btn"
                    :class="{ 'segment-btn-active': recurrence === SlotRecurrence.Biweekly }"
                    @click="recurrence = SlotRecurrence.Biweekly"
                >
                    {{ t('availability.form.everyTwoWeeks') }}
                </button>
                <button
                    class="segment-btn"
                    :class="{ 'segment-btn-active': recurrence === SlotRecurrence.Monthly }"
                    @click="recurrence = SlotRecurrence.Monthly"
                >
                    {{ t('availability.form.everyMonth') }}
                </button>
                <button
                    class="segment-btn"
                    :class="{ 'segment-btn-active': recurrence === SlotRecurrence.Once }"
                    @click="recurrence = SlotRecurrence.Once"
                >
                    {{ t('availability.form.once') }}
                </button>
            </div>
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.day') }}</span>
            <select
                v-if="recurrence === SlotRecurrence.Weekly"
                v-model.number="weekday"
                class="form-select"
            >
                <option
                    v-for="(name, index) in weekdayNames()"
                    :key="index"
                    :value="index"
                >
                    {{ name }}
                </option>
            </select>
            <input
                v-else
                v-model="dateIso"
                type="date"
                class="form-input"
                :min="todayLocalDateIso()"
            />
            <span
                v-if="recurrenceHint"
                class="recurrence-hint"
                >{{ recurrenceHint }}</span
            >
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.start') }}</span>
            <input
                v-model="startTime"
                type="time"
                step="3600"
                class="form-time"
                @change="onStartChange"
            />
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.end') }}</span>
            <input
                v-model="endTime"
                type="time"
                step="3600"
                class="form-time"
            />
            <span
                v-if="endNextDay"
                class="next-day-hint"
                >{{ t('availability.form.nextDay') }}</span
            >
        </div>

        <div class="form-row">
            <span class="form-label">{{ t('availability.form.type') }}</span>
            <div class="segment">
                <button
                    v-for="option in categoryOptions"
                    :key="option.value"
                    class="segment-btn"
                    :class="{ 'segment-btn-active': category === option.value }"
                    @click="category = option.value"
                >
                    {{ option.label }}
                </button>
            </div>
        </div>

        <div class="form-actions">
            <button
                class="cancel-btn"
                @click="emit('cancel')"
            >
                {{ t('common.cancel') }}
            </button>
            <button
                class="save-btn"
                :disabled="!canSave"
                @click="onSave"
            >
                {{ t('availability.form.save') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { AvailabilitySlot, SlotCategory, SlotRecurrence } from '@/shared/types/availability.ts'
import {
    DEFAULT_SLOT_DURATION_HOURS,
    localTimezone,
    todayLocalDateIso,
    weekdayNames,
} from '@/client/gateway/availabilityTime.ts'
import { t } from '@/client/i18n/index.ts'

const props = defineProps<{
    // Prefill values for the form. May be an existing slot ( edit ), a provisional slot
    // built from a clicked cell, or a shared slot ; whether it becomes a new slot or an
    // update is decided by the caller from its id. Absent means a blank new slot.
    initialSlot?: AvailabilitySlot | null
    // The language board this slot is being added to, shown as a reminder.
    languageName?: string
    // Prefill for the name field : the player's name, or empty when it is still the
    // placeholder default. The player must confirm or type one before saving.
    defaultName?: string
}>()

const emit = defineEmits<{
    save: [slot: AvailabilitySlot, name: string]
    cancel: []
}>()

const categoryOptions = computed(() => [
    { value: SlotCategory.Casual, label: t('lobby.casual') },
    { value: SlotCategory.Competitive, label: t('lobby.competitive') },
    { value: SlotCategory.Both, label: t('availability.form.both') },
])

// Local weekday of today, so a fresh weekly slot defaults to a sensible day.
function todayWeekday(): number {
    return (new Date().getDay() + 6) % 7
}

const playerName = ref(props.defaultName ?? '')
const recurrence = ref<SlotRecurrence>(SlotRecurrence.Weekly)
const weekday = ref(todayWeekday())
const dateIso = ref(todayLocalDateIso())
const startHour = ref(21)
const endHour = ref((21 + DEFAULT_SLOT_DURATION_HOURS) % 24)
const category = ref<SlotCategory>(SlotCategory.Both)

// Prefill from the provided slot. Slots store wall-clock values directly, so the fields
// map across with no timezone conversion.
if (props.initialSlot) {
    const existing = props.initialSlot
    category.value = existing.category
    recurrence.value = existing.recurrence
    startHour.value = existing.startHour
    endHour.value = (existing.startHour + existing.durationHours) % 24
    if (existing.recurrence === SlotRecurrence.Weekly) {
        weekday.value = existing.weekday
    } else {
        dateIso.value = existing.date
    }
}

// Bind the native time inputs ( which speak "HH:MM" strings ) to the hour numbers.
function hourToTime(hour: number): string {
    return `${hour.toString().padStart(2, '0')}:00`
}

function timeToHour(value: string): number {
    const hour = Number.parseInt(value.slice(0, 2), 10)
    return Number.isFinite(hour) ? hour : 0
}

const startTime = computed({
    get: () => hourToTime(startHour.value),
    set: value => {
        startHour.value = timeToHour(value)
    },
})

const endTime = computed({
    get: () => hourToTime(endHour.value),
    set: value => {
        endHour.value = timeToHour(value)
    },
})

// When the start moves, snap the end to the default two-hour duration. Only fires on
// user interaction, so it never overrides the prefilled end of an edited slot.
function onStartChange() {
    endHour.value = (startHour.value + DEFAULT_SLOT_DURATION_HOURS) % 24
}

// The slot spills into the next day when the end hour is at or before the start.
const endNextDay = computed(() => endHour.value <= startHour.value)

// Biweekly and monthly slots are anchored to the picked date rather than a plain
// weekday, so the field needs a hint explaining how they repeat from there. "Monthly" is
// a fixed four-week cadence, so it always lands on the same weekday.
const recurrenceHint = computed(() => {
    if (recurrence.value === SlotRecurrence.Biweekly) {
        return t('availability.form.repeatsBiweekly')
    }
    if (recurrence.value === SlotRecurrence.Monthly) {
        return t('availability.form.repeatsMonthly')
    }
    return ''
})

function durationHours(): number {
    return (endHour.value - startHour.value + 24) % 24 || 24
}

// The name field is mandatory : an empty ( or whitespace-only ) name blocks saving.
const canSave = computed(() => playerName.value.trim().length > 0)

function onSave() {
    if (!canSave.value) {
        return
    }
    const id = props.initialSlot?.id ?? crypto.randomUUID()
    // Keep an existing slot's timezone ( so editing, or a shared slot opened from another
    // zone, preserves its instant ) ; a brand-new slot is stamped with the creator's zone.
    const timezone = props.initialSlot?.timezone ?? localTimezone()
    const common = {
        id,
        category: category.value,
        timezone,
        startHour: startHour.value,
        durationHours: durationHours(),
    }

    const trimmedName = playerName.value.trim()

    if (recurrence.value === SlotRecurrence.Weekly) {
        emit(
            'save',
            { ...common, recurrence: SlotRecurrence.Weekly, weekday: weekday.value },
            trimmedName,
        )
        return
    }

    emit('save', { ...common, recurrence: recurrence.value, date: dateIso.value }, trimmedName)
}
</script>

<style lang="scss" scoped>
.slot-form {
    @include list-item;
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
    gap: 0.75rem;
    padding: 1rem;
    border-radius: 0;
}

.form-row {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.form-label {
    width: 5rem;
    flex-shrink: 0;
    color: $silver-grey;
    font-size: 0.9rem;
}

.form-select,
.form-input {
    @include input-base;
    width: auto;
    min-width: 12rem;
}

.form-time {
    @include input-base;
    width: auto;
}

.next-day-hint,
.recurrence-hint {
    color: $silver-grey;
    font-size: 0.8rem;
    font-style: italic;
}

.form-input-invalid {
    border-color: $crimson-red;
}

.name-error {
    color: $rose-red;
    font-size: 0.8rem;
}

.active-language {
    @include active-language;
}

.segment {
    display: flex;
    gap: 0.25rem;
}

.segment-btn {
    @include tab-button;
    padding: 0.4rem 0.9rem;

    &.segment-btn-active {
        @include tab-button-active;
    }
}

.form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
    margin-top: 0.25rem;
}

.cancel-btn {
    @include button-dark-grey;
    padding: 0.5rem 1rem;
}

.save-btn {
    @include button-purple;
    padding: 0.5rem 1.25rem;
}

/**
 *  Mobile ( smartphone ) layout. This form lives inside the Player Availability
 *  modal, which is reachable from a phone via shared links, so its rows and
 *  segmented controls need to wrap instead of overflowing the narrow dialog.
 */
@media (max-width: 640px) {
    .form-row {
        flex-wrap: wrap;
        gap: 0.5rem 0.75rem;
    }

    // The day picker and date input stretch to fill the row rather than holding a
    // fixed 12rem that pushes past the dialog edge.
    .form-select,
    .form-input {
        min-width: 0;
        width: 100%;
        flex: 1;
    }

    // Recurrence and type options wrap onto multiple lines when they can't sit in one.
    .segment {
        flex-wrap: wrap;
    }
}
</style>
