import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/** Call `callback` when the pointer is pressed anywhere out of `element` */
export function useClickOutside(element: Ref<HTMLElement | undefined>, callback: () => void) {
    function onPointerDown(event: PointerEvent) {
        if (element.value && !element.value.contains(event.target as Node)) {
            callback()
        }
    }

    onMounted(() => {
        document.addEventListener('pointerdown', onPointerDown)
    })

    onBeforeUnmount(() => {
        document.removeEventListener('pointerdown', onPointerDown)
    })
}
