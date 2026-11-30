import { ref } from 'vue'
import * as logging from '@/client/logging.ts'

const COPIED_FEEDBACK_DURATION = 2000 // milliseconds

// Copy a text, with a `copied` flag raised for a moment as feedback
export function useCopyToClipboard() {
    const copied = ref(false)
    let timer: ReturnType<typeof setTimeout> | null = null

    async function copy(text: string) {
        try {
            await navigator.clipboard.writeText(text)
            copied.value = true
            if (timer) {
                clearTimeout(timer)
            }
            timer = setTimeout(() => {
                copied.value = false
                timer = null
            }, COPIED_FEEDBACK_DURATION)
        } catch (error) {
            logging.captureException(error)
        }
    }

    return { copied, copy }
}
