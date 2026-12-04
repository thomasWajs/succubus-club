/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_NODE_ENV: string

    readonly VITE_SENTRY_ENV?: string
    readonly VITE_SENTRY_DSN?: string
    readonly SENTRY_HOST?: string
    readonly SENTRY_PROJECT_IDS?: string

    readonly VITE_FAST_TRACK_MULTIPLAYER?: string
    readonly VITE_FAST_TRACK_TRAIN_GAME?: string
    readonly VITE_ENGINE_SERVER?: string
    readonly VITE_ENGINE_BOT_PROFILE?: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}

declare global {
    declare const ATLAS_TEXTURE_HASH: string
    declare const ATLAS_JSON_HASH: string

    interface Uint8Array {
        toBase64(): string
    }

    interface Uint8ArrayConstructor {
        fromBase64(base64: string): Uint8Array
    }
}

export {}
