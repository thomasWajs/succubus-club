import { t } from '@/client/i18n/index.ts'
import '@/client/styles/main.scss'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from '@/client/SuccubusApp.vue'
import { followCardLanguage, loadAllResources } from '@/client/resources'
import { uiLanguage } from '@/client/i18n/uiLanguage.ts'
import * as logging from '@/client/logging.ts'
import { initSentryPiniaPlugin } from '@/client/logging.ts'
import router from '@/client/ui/router.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { isMobileDevice } from '@/client/game/display.ts'
import { startIdleMonitoring } from '@/client/multiplayer/idle.ts'
import { installI18n } from '@/client/i18n/index.ts'
import { initClient } from '@/client/initClient.ts'
import { injectDisciplineSprite } from '@/client/game/disciplineSprite.ts'
import { resumeEngineGame } from '@/client/engine/setup.ts'

const app = createApp(App)
logging.initGlobalErrorHandling()
logging.initSentry(app)

/**
 * User Feedback Widget customization
 *
 * There's not part attribute to do it in pure-CSS,
 * so we must access the shadow DOM here in js
 */
const widgetActor = document
    .querySelector('#sentry-feedback')
    ?.shadowRoot?.querySelector('.widget__actor') as HTMLElement
if (widgetActor) {
    widgetActor.style.margin = '4px'
    widgetActor.style.padding = '5px'
    widgetActor.style.fontSize = '14px'
    widgetActor.style.color = '#cccccc'
    widgetActor.style.borderRadius = '3px'
    widgetActor.style.border = 'none'
    widgetActor.style.backgroundColor = '#4a4250'
}
// Disable keystrokes that happens in the widget shadow DOM
for (const eventType of ['keydown', 'keyup']) {
    document
        .querySelector('#sentry-feedback')
        ?.addEventListener(eventType, e => e.stopPropagation())
}

const pinia = createPinia()
initSentryPiniaPlugin(pinia)
app.use(pinia)
app.use(router)
installI18n(app)

initClient()

// Assemble the discipline icon sprite once, so icons render with no per-icon
// network request on first display.
injectDisciplineSprite()

app.mount('#mountMe')

startIdleMonitoring()

// Load resources in the background
// Don't bother to pull in 5Mb of resources if the user is on mobile.
if (!isMobileDevice) {
    // Before the loading, so a language picked meanwhile is followed too
    followCardLanguage()
    loadAllResources(uiLanguage.value).catch(e => {
        useBusStore().alertError(t('alerts.loadResources'))

        logging.captureException(e)
    })

    // A game with the rules engine that a reload interrupted
    resumeEngineGame()
}
