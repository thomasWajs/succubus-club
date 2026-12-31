import Dexie, { Entity, type EntityTable } from 'dexie'
import { toRaw } from 'vue'
import { GameType } from '@/shared/types/state.ts'
import { setUser } from '@sentry/vue'
import {
    CommunicationMode,
    PermanentId,
    RoomId,
    Seating,
    SerializedGame,
} from '@/shared/types/multiplayer.ts'
import { AvatarId, Deck, DeckList } from '@/shared/types/gateway.ts'
import { ConductorState } from '@/client/bot/conductor.ts'
import type { KeyModifiers } from '@/client/game/keyModifiers.ts'
import { GameId } from '@/shared/types/model.ts' // If you know, you know ;-)

// If you know, you know ;-)
export const DEFAULT_PLAYER_NAME = 'The Unnamed'

export enum DeckSource {
    Precon = 'Precon',
    Vdb = 'VDB',
    VtesDecks = 'VtesDecks',
    Amaranth = 'Amaranth',
    Text = 'Text',
}

export enum WorldAlignment {
    TopRight = 'TopRight',
    Center = 'Center',
}

// What hovering a card is for
export enum CardHoverMode {
    Buttons = 'Buttons', // Show the action buttons on the card
    Shortcuts = 'Shortcuts', // The keyboard shortcuts apply to the card
}

export type UserPreferences = {
    worldAlignment?: WorldAlignment
    glowInHand?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    glowInPlay?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    snapToGrid?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    alignmentGuides?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    cardGrouping?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    actionDeclaration?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    usageEditor?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    turnNotification?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    showBleedTarget?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    cardHoverMode?: CardHoverMode
    automaticCostPayment?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    autoReplaceCards?: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    // CommandName ==> key ( `repr` names the key alone, without its modifiers )
    keyBindings?: Record<string, { repr: string; keyCode: number; modifiers?: KeyModifiers }>
}

export class DbUserProfile extends Entity<SuccubusDb> {
    id: number
    permanentId: PermanentId
    secret?: string // Never shared with peers, proves to SCS that we own the permanentId
    playerName: string
    avatar: string | null
    avatarFirebaseId: AvatarId | null
    preferences: UserPreferences
    lastDeckId: number | null
    lastMultiGameId: RoomId
    lastMultiGameDate: Date | null

    static async get() {
        let userProfile = await db.userProfile.limit(1).first()
        if (!userProfile) {
            db.userProfile.add({
                permanentId: crypto.randomUUID(),
                secret: crypto.randomUUID() + crypto.randomUUID(),
                playerName: DEFAULT_PLAYER_NAME,
                avatar: null,
                avatarFirebaseId: null,
                preferences: {},
                lastDeckId: null,
                lastMultiGameId: '',
                lastMultiGameDate: new Date(),
            })
            userProfile = await db.userProfile.limit(1).first()

            // If still undefined after adding, something went wrong
            if (!userProfile) {
                throw new Error('Failed to create or retrieve user profile')
            }
        }

        // Profiles created before the secret existed get one now
        if (!userProfile.secret) {
            userProfile.secret = crypto.randomUUID() + crypto.randomUUID()
            await db.userProfile.put(toRaw(userProfile))
        }

        // Set the Sentry User
        setUser({
            id: userProfile.permanentId,
            username: userProfile.playerName,
        })

        return userProfile
    }

    async save() {
        // toRaw is needed to save as a plain object, without reactivity wrappers
        await db.userProfile.put(toRaw(this))

        // Update the Sentry User
        setUser({
            id: this.permanentId,
            username: this.playerName,
        })
    }

    async setLastMultiGame(roomId: RoomId) {
        this.lastMultiGameId = roomId
        this.lastMultiGameDate = new Date()
        await this.save()
    }
}

export class DbDeck extends Entity<SuccubusDb> implements Deck {
    id: number
    name: string
    source: DeckSource
    sourceValue: string
    cards: DeckList
    lastUsed: Date

    static async create(name: string, cards: DeckList, source: DeckSource, sourceValue: string) {
        const deckId = await db.decks.add({
            name,
            source,
            sourceValue,
            cards,
            lastUsed: new Date(),
        })
        const deck = await DbDeck.get(deckId)
        if (!deck) {
            throw new Error('Error while creating the deck')
        }
        return deck as DbDeck
    }

    static async get(deckId: number) {
        return (await db.decks.get(deckId)) ?? null
    }

    async delete() {
        await db.decks.delete(this.id)
    }
}

export class DbSavedGame extends Entity<SuccubusDb> {
    id: number
    date: Date
    name: string
    isAutoSave: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    gameType: GameType
    roomId: RoomId
    roomName: string
    password: string
    communication: CommunicationMode
    isCasual: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    allowSpectators: number // We cannot index boolean with Dexie, so fallback on 0=false / 1=true
    seating: Seating
    competingPlayers: PermanentId[]
    gameId: GameId
    game: SerializedGame
    conductorState?: ConductorState
}

/**
 * A generic key-value store, handy for binary blobs (e.g. the custom tabletop
 * background) that don't belong in the frequently-saved user profile.
 */
export class DbSetting extends Entity<SuccubusDb> {
    key: string
    value: unknown
}

export class SuccubusDb extends Dexie {
    userProfile: EntityTable<DbUserProfile, 'id'>
    decks: EntityTable<DbDeck, 'id'>
    // The exclamation mark is here to fix a known Dexie + TypeScript issue
    // caused by Dexie's complex generic type chain.
    savedGames!: EntityTable<DbSavedGame, 'id'>
    settings!: EntityTable<DbSetting, 'key'>

    constructor() {
        super('SuccubusDb')
        this.version(1).stores({
            userProfile: '++id',
            decks: '++id, lastUsed',
            savedGames: '++id, isAutoSave, date',
        })
        this.version(2).stores({
            settings: 'key',
        })
        this.userProfile.mapToClass(DbUserProfile)
        this.decks.mapToClass(DbDeck)
        this.savedGames.mapToClass(DbSavedGame)
        this.settings.mapToClass(DbSetting)
    }
}

export const db = new SuccubusDb()
