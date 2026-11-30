import { ArrayQueue, LinearBackoff, Websocket, WebsocketBuilder } from 'websocket-ts'
import Ably, { InboundMessage, RealtimeChannel } from 'ably'
import Objects from 'ably/objects'
import { FirebaseApp, initializeApp } from 'firebase/app'
import {
    Bytes as fsBytes,
    collection as fsCollection,
    deleteDoc as fsDeleteDoc,
    doc as fsDoc,
    Firestore,
    getDoc as fsGetDoc,
    getFirestore as _getFirestore,
    onSnapshot as fsOnSnapshot,
    setDoc as fsSetDoc,
    Timestamp as fsTimestamp,
} from 'firebase/firestore'
import {
    Database,
    DataSnapshot,
    get as rtdbGet,
    getDatabase,
    limitToLast as rtdbLimitToLast,
    onChildAdded as rtdbOnChildAdded,
    onChildChanged as rtdbOnChildChanged,
    onChildRemoved as rtdbOnChildRemoved,
    push as rtdbPush,
    query as rtdbQuery,
    ref as rtdbRef,
    remove as rtdbRemove,
    serverTimestamp as rtdbServerTimestamp,
    set as rtdbSet,
    update as rtdbUpdate,
} from 'firebase/database'
import { Auth, getAuth as _getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { useMultiplayerStore } from '@/client/store/multiplayer.ts'
import {
    AblyMessage,
    MultiplayerMessageType,
    ScsClientMessage,
    ScsServerMessage,
    ScsStatus,
} from '@/shared/types/multiplayer.ts'
import * as logging from '@/client/logging.ts'
import { useBusStore } from '@/client/store/bus.ts'
import { NotInAGameRoom } from '@/client/types.ts'

export function simulateNetworkDelay(time: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, time))
}

export type MessageHandler<T = ScsServerMessage> = (data: T) => void | Promise<void>

/**
 * SCS : Succubus Club Server
 */

const SCS_URL = import.meta.env.VITE_SCS_URL

export class ScsClient {
    private ws: Websocket
    private openHandler: VoidFunction | null = null
    private closeHandler: VoidFunction | null = null
    private messageHandlers = new Map<MultiplayerMessageType, Set<MessageHandler>>()

    public connect() {
        // Prevent auto-reconnect when the user is exiting the tab with a refresh
        window.addEventListener('beforeunload', () => {
            this.disconnect()
        })

        const multiplayer = useMultiplayerStore()
        multiplayer.scsStatus = ScsStatus.Connecting
        this.ws = new WebsocketBuilder(SCS_URL)
            .withBackoff(new LinearBackoff(0, 2000, 30000))
            .withBuffer(new ArrayQueue())
            .onOpen(() => {
                multiplayer.scsStatus = ScsStatus.Connected
                this.openHandler?.()
            })
            .onClose(() => {
                // The server closes right after telling us about a version mismatch :
                // keep that status, it is more informative than a plain disconnection.
                if (
                    multiplayer.scsStatus != ScsStatus.Outdated &&
                    multiplayer.scsStatus != ScsStatus.Updating
                ) {
                    multiplayer.scsStatus = ScsStatus.Disconnected
                }
                this.closeHandler?.()
            })
            .onMessage((_ws, event) => {
                try {
                    const message: ScsServerMessage = JSON.parse(event.data as string)
                    this.handleMessage(message)
                } catch (error) {
                    logging.captureMessage(`Failed to parse message: ${error}`, 'error')
                }
            })
            .build()
    }

    private handleMessage(message: ScsServerMessage) {
        const type = message.type
        if (typeof type !== 'string' || !this.messageHandlers.has(type)) return

        this.messageHandlers.get(type)?.forEach(handler => {
            // Capture all errors on receivers
            try {
                handler(message)
            } catch (error) {
                logging.captureException(error)
            }
        })
    }

    send(message: ScsClientMessage) {
        // Capture all errors on senders
        try {
            if (this.ws) {
                this.ws.send(JSON.stringify(message))
            }
        } catch (e) {
            const bus = useBusStore()
            logging.captureException(e)
            bus.alertWarning('Experiencing connection issues')
        }
    }

    // Same check websocket-ts uses to decide between sending and buffering a message
    isOpen(): boolean {
        return this.ws?.readyState === WebSocket.OPEN
    }

    onOpen(openHandler: VoidFunction) {
        this.openHandler = openHandler
    }

    onClose(closeHandler: VoidFunction) {
        this.closeHandler = closeHandler
    }

    on<T = unknown>(type: MultiplayerMessageType, handler: MessageHandler<T>) {
        if (!this.messageHandlers.has(type)) {
            this.messageHandlers.set(type, new Set())
        }
        this.messageHandlers.get(type)?.add(handler as MessageHandler)
    }

    // Close the connection for good : unlike a network loss, it is not retried.
    stopReconnecting() {
        this.ws?.close()
    }

    disconnect() {
        const multiplayer = useMultiplayerStore()

        if (
            multiplayer.scsStatus == ScsStatus.Disconnected ||
            multiplayer.scsStatus == ScsStatus.Disconnecting ||
            multiplayer.scsStatus == ScsStatus.Outdated
        ) {
            return
        }

        multiplayer.scsStatus = ScsStatus.Disconnecting
        this.openHandler = null
        this.closeHandler = null
        this.messageHandlers.clear()
        this.ws?.close()
    }
}

let scsClient: ScsClient | null = null

export function getScsClient() {
    if (!scsClient) {
        scsClient = new ScsClient()
    }
    return scsClient
}

export function releaseScsClient() {
    if (scsClient) {
        scsClient.disconnect()
    }
    scsClient = null
}

/**
 * Ably
 */

const ABRUPT_DISCONNECTION_DELAY = 5 * 1000 // 5 seconds

let ably: Ably.Realtime | null = null

export function getAbly(): Ably.Realtime {
    if (!ably) {
        const multiplayer = useMultiplayerStore()

        const ablyConfig: Record<string, unknown> = {
            clientId: multiplayer.selfUser.permId,
            echoMessages: false,
            plugins: { Objects },
            transportParams: {
                remainPresentFor: ABRUPT_DISCONNECTION_DELAY,
            },
        }
        if (import.meta.env.DEV) {
            ablyConfig.key = import.meta.env.VITE_ABLY_API_KEY
        } else {
            ablyConfig.authUrl = '/api/ablyAuth'
            ablyConfig.authMethod = 'POST'
            ablyConfig.authHeaders = { clientId: multiplayer.selfUser.permId }
        }
        ably = new Ably.Realtime(ablyConfig)
    }
    return ably
}

export async function ablySubscribe<T>(
    channel: RealtimeChannel,
    messageType: MultiplayerMessageType,
    messageHandler: MessageHandler<T>,
) {
    await channel.subscribe(messageType, async (message: InboundMessage) => {
        // Capture all errors on receivers
        try {
            await messageHandler(message.data as T)
        } catch (e) {
            if (e instanceof NotInAGameRoom) {
                useBusStore().alertError(
                    "Oops, looks like you've been disconnected. Refresh the page to reconnect.",
                )
            } else {
                logging.captureException(e)
            }
        }
    })
}

export async function ablyPublish(
    channel: RealtimeChannel,
    messageType: MultiplayerMessageType,
    message: AblyMessage,
) {
    /*
        if (messageType == PubsubMessageType.GameMutation) {
            await simulateNetworkDelay(useGameStateStore().centralPlayerSeatingIndex * 1500)
        }
     */

    // Capture all errors on senders
    try {
        await channel.publish(messageType, message)
    } catch (e) {
        const bus = useBusStore()
        logging.captureException(e)
        bus.alertWarning('Experiencing connection issues')
    }
}

export async function detachAndReleaseChannel(channel: Ably.RealtimeChannel) {
    const channelName = channel.name

    // The channel will transition to detached state when completing detachChannel()
    channel.on('detached', () => {
        try {
            getAbly().channels.release(channelName)
        } catch (error) {
            logging.captureException(error)
        }
    })

    try {
        await channel.detach()
    } catch (error) {
        if (
            error instanceof Error &&
            error.message !== 'Connection closed' &&
            error.message !== 'Connection to server unavailable' &&
            error.message !== 'Client configured authentication provider request failed' &&
            error.message !== 'Unable to connect (network unreachable)'
        ) {
            logging.captureException(error)
        }
    }
}

/**
 * Firebase
 */

let firebase: FirebaseApp | null = null
let rtdb: Database | null = null
let firestore: Firestore | null = null
let auth: Auth | null = null
let anonymousAuth: Promise<string> | null = null

export function getFirebase(): FirebaseApp {
    if (!firebase) {
        firebase = initializeApp({
            apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
            authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
            databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
            projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
            storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
            messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
            appId: import.meta.env.VITE_FIREBASE_APP_ID,
        })
        initAppCheck(firebase)
    }
    return firebase
}

// App Check attests that requests come from our real web app ( via reCAPTCHA Enterprise ),
// blocking scripts that hit the Firebase backend directly. It's opt-in through the
// env var so environments without a site key configured keep working unchanged.
// Each token fetch is a billed reCAPTCHA assessment ( free tier : 10k per month ).
function initAppCheck(app: FirebaseApp) {
    const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY
    if (!siteKey) {
        return
    }
    // On localhost, reCAPTCHA can't attest the origin, so use the debug provider :
    // the token printed in the console must be registered in the Firebase console.
    if (import.meta.env.DEV) {
        ;(
            self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }
        ).FIREBASE_APPCHECK_DEBUG_TOKEN = true
    }
    initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        // Off on purpose : a token is only fetched when a request needs one, so idle
        // tabs and visitors who never reach Firebase don't consume assessments.
        isTokenAutoRefreshEnabled: false,
    })
}

// In firebase terminology, RTDB stands for "Real-Time Database"
export function getRtdb() {
    if (!rtdb) {
        rtdb = getDatabase(getFirebase())
    }
    return rtdb
}

export function getFirestore() {
    if (!firestore) {
        firestore = _getFirestore(getFirebase())
    }
    return firestore
}

export function getAuth() {
    if (!auth) {
        auth = _getAuth(getFirebase())
    }
    return auth
}

// Ensure an anonymous Firebase session and resolve with its uid. There's no login
// UX : the uid is an invisible, non-spoofable per-browser identity used to gate and
// rate-limit chat writes in the security rules. The sign-in is cached so repeated
// callers share one session.
export function ensureAnonymousAuth(): Promise<string> {
    if (!anonymousAuth) {
        const firebaseAuth = getAuth()
        anonymousAuth = new Promise<string>((resolve, reject) => {
            const unsubscribe = onAuthStateChanged(firebaseAuth, user => {
                if (user) {
                    unsubscribe()
                    resolve(user.uid)
                }
            })
            signInAnonymously(firebaseAuth).catch(error => {
                unsubscribe()
                anonymousAuth = null
                reject(error)
            })
        })
    }
    return anonymousAuth
}

// Make aliases to avoid name collision with vue ref
export { DataSnapshot, rtdbRef, rtdbGet, rtdbSet, rtdbRemove }
export { rtdbPush, rtdbQuery, rtdbLimitToLast, rtdbOnChildAdded, rtdbServerTimestamp, rtdbUpdate }
export { rtdbOnChildChanged, rtdbOnChildRemoved }
export { fsCollection, fsDoc, fsSetDoc, fsGetDoc, fsDeleteDoc, fsOnSnapshot, fsBytes, fsTimestamp }
