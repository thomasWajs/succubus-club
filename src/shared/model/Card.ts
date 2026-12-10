import { BaseModel } from '@/shared/model/BaseModel.ts'
import {
    ACTION_TYPES,
    ActionVerb,
    DEFAULT_CARD_ATTRS,
    Discipline,
    DisciplineLevel,
    LibraryCardType,
    Marker,
    TITLE_BALLOTS,
    TITLE_VOTES,
} from '@/shared/const/model.ts'
import { CRYPT_CARD_IMPLEMENTATIONS } from '@/shared/cardImpl'
import * as cardVisibility from '@/shared/state/cards/cardVisibility.ts'
import { GRID_SIZE, OVERLAP_SLIDE } from '@/shared/const/game.ts'
import { KrcgId } from '@/shared/types/gateway.ts'
import { AnyCardRegion, CardOid, GameId, ObjectId, PlayerOid } from '@/shared/types/model.ts'
import {
    CardResource,
    CryptCardResource,
    Disciplines,
    LibraryCardResource,
} from '@/shared/types/resources.ts'
import { gameResources, getCardTranslation } from '@/shared/registries.ts'

// Markers for hidden crypt cards in SCS mode :
// We know they are vampires, but can't know their attrs at init.
export const UNKNOWN_MINION_ATTRS = 'UNKNOWN_MINION_ATTRS' as const
export const UNKNOWN_VAMPIRE_ATTRS = 'UNKNOWN_VAMPIRE_ATTRS' as const

class MinionAttributes {
    capacity = 0 // capacity for vampire, starting life for allies
    disciplines = {} as Disciplines // Some allies can play card as a vampire with a discipline

    bleed = DEFAULT_CARD_ATTRS.Bleed
    stealth = DEFAULT_CARD_ATTRS.Stealth
    intercept = DEFAULT_CARD_ATTRS.Intercept
    strength = DEFAULT_CARD_ATTRS.Strength
}

class VampireAttributes {
    clan = ''
    sect = ''
    title = ''
    hunt = DEFAULT_CARD_ATTRS.Hunt
    vote = DEFAULT_CARD_ATTRS.Vote
    ballot = DEFAULT_CARD_ATTRS.Ballot
    //traits: Trait[]
}

export type CounterColor = 'green' | 'orange' | 'purple'

// The Card field holding the amount of counters, for each color
export const COUNTER_FIELDS = {
    green: 'greenCounter',
    orange: 'orangeCounter',
    purple: 'purpleCounter',
} as const satisfies Record<CounterColor, string>

export type PropertiesInPlay = {
    isLocked: boolean
    isFlipped: boolean
    blood: number
    greenCounter: number
    orangeCounter: number
    purpleCounter: number
    markers: string[]
}

export function isCryptId(krcgId: KrcgId | number) {
    // Krcg id of crypt card begins by 2, library begins by 1
    return krcgId.toString()[0] == '2'
}

export abstract class Card extends BaseModel implements PropertiesInPlay {
    x = 0 // This is relative to its container, with origin=0
    y = 0 // This is relative to its container, with origin=0
    isLocked = false
    isFlipped = false
    isCrypt: boolean // Used to show the correct backcard when we don't know the krcgId

    blood = 0
    greenCounter = 0
    orangeCounter = 0
    purpleCounter = 0

    markers = [] as string[]

    minionAttrs?: MinionAttributes | typeof UNKNOWN_MINION_ATTRS
    vampireAttrs?: VampireAttributes | typeof UNKNOWN_VAMPIRE_ATTRS

    protected constructor(
        public gameId: GameId,
        public oid: CardOid,
        public ownerOid: PlayerOid,
    ) {
        super(gameId, oid)
    }

    abstract get resource(): CardResource | undefined

    get krcgId(): KrcgId | undefined {
        return this.gameState.knownCards[this.oid]
    }

    get name() {
        return this.resource?.name ?? ''
    }

    get rulings() {
        return this.resource?.rulings ?? []
    }

    get text() {
        return this.resource?.text ?? ''
    }

    // The name and the text in the language of the reader, for display only : the game logic and the
    // log's short names keep reading the English ones
    get displayName() {
        return (this.krcgId && getCardTranslation(this.krcgId)?.name) || this.name
    }

    get displayText() {
        return (this.krcgId && getCardTranslation(this.krcgId)?.text) || this.text
    }

    get owner() {
        return this.gameState.players[this.ownerOid]
    }

    // An explicit "take control" overrides the default controller rules below.
    // Otherwise, the controller is the owner of the region of the card.
    // Except for Master Cards, which most of the time stay under the control of their owner.
    get controllerOid(): ObjectId {
        const takeoverOid = this.gameState.takeovers[this.oid]
        if (takeoverOid) {
            return takeoverOid
        }
        if (this instanceof LibraryCard && this.isType.master) {
            return this.owner.oid
        }
        return this.region.owner?.oid ?? this.owner.oid
    }

    get controller() {
        return this.gameState.players[this.controllerOid]
    }

    get region() {
        return this.gameState.cardLocations[this.oid] ?? this.gameState.limboRegion
    }

    // Shortcuts to check this card's region
    get isIn() {
        return this.region.is
    }

    get position(): number {
        return this.region.indexOf(this)
    }

    abstract initMinionAttrs(): void

    updatePropertiesInPlay(props: PropertiesInPlay) {
        Object.assign(this, props)
    }

    isMinion(): this is Minion {
        return !!this.minionAttrs
    }

    isVampire(): this is Vampire {
        return !!this.vampireAttrs
    }

    // Game terminology for the `blood` counter : it is "life" on an ally,
    // and "blood" everywhere else ( vampires, and non-minion cards holding blood ).
    get bloodName(): 'blood' | 'life' {
        return this.minionAttrs && !this.vampireAttrs ? 'life' : 'blood'
    }

    becomeMinion() {
        if (!this.minionAttrs) {
            this.minionAttrs = new MinionAttributes()
        }
    }

    becomeVampire() {
        this.becomeMinion()
        if (!this.vampireAttrs) {
            this.vampireAttrs = new VampireAttributes()
        }
    }

    getPlayerVision() {
        return cardVisibility.getPlayerVision(this)
    }

    setCoordinates(x: number, y: number) {
        // If we overlap another card
        for (let i = 0; i < this.region.cards.length; i++) {
            const card = this.region.cards[i]
            if (card.x == x && card.y == y && card.oid != this.oid) {
                // In uncontrolled, only slide on the right
                if (this.isIn.uncontrolled) {
                    x += 8 * GRID_SIZE
                }
                // In other regions, slide on the corner
                else {
                    x += OVERLAP_SLIDE
                    y -= OVERLAP_SLIDE
                }
                // Re-run the loop from the start
                i = -1
            }
        }

        this.x = x
        this.y = y
    }

    lock() {
        this.isLocked = true
    }

    unlock() {
        this.isLocked = false
    }

    flip() {
        this.isFlipped = !this.isFlipped
    }

    changeBlood(amount: number) {
        this.blood = Math.max(0, this.blood + amount)
    }

    hasMarker(marker: Marker) {
        return this.markers.includes(marker)
    }

    // Shortcut to check for discipline
    hasDiscipline(discipline: Discipline, level: DisciplineLevel) {
        return (
            this.isMinion() &&
            this.minionAttrs.disciplines[discipline] &&
            this.minionAttrs.disciplines[discipline] >= level
        )
    }

    // Does the cards have a "during X phase" that apply in the current state ?
    isDuringCurrentPhase() {
        // Glow only card that are controlled and visible
        if (!this.isIn.controlled || !cardVisibility.anyoneCanSee(this)) {
            return false
        }

        const gameState = this.gameState
        const phase = gameState.turnPhase.toLowerCase()

        return (
            // Match "during each [...] phase"
            new RegExp(`during each(.)*${phase} phase`, 'i').test(this.text) ||
            // Match "during their [...] phase"
            (this.region.owner == gameState.activePlayer &&
                new RegExp(`during(.)*their(.)*${phase} phase`, 'i').test(this.text)) ||
            // Match "during your [...] phase"
            (this.controller == gameState.activePlayer &&
                new RegExp(`during your ${phase} phase`, 'i').test(this.text)) ||
            // Match "during this [...] phase"
            (this.controller == gameState.activePlayer &&
                new RegExp(`during this(.)*${phase} phase`, 'i').test(this.text))
        )
    }

    // Can this library card become a vampire by cardtext ( embrace-like )
    isEmbraceLike() {
        return new RegExp(`becomes a.*(\\d[ -]|same.*)capacity`, 'i').test(this.text)
    }

    // Can this card put a referendum to the table by cardtext ?
    canCallReferendum() {
        return new RegExp(`(can|may) call .* referendum`, 'i').test(this.text)
    }

    canBeInfluenced() {
        return this.isVampire() && (this.isIn.uncontrolled || (this.isIn.table && this.isFlipped))
    }

    // An uncontrolled vampire influenced up to its capacity, ready to be moved to the ready region
    canMoveToReady() {
        if (!this.isVampire() || !this.isIn.uncontrolled) {
            return false
        }
        // The capacity is unknown ( undefined ) while the attrs are still UNKNOWN_MINION_ATTRS
        const capacity = this.minionAttrs.capacity
        return capacity > 0 && this.blood >= capacity
    }

    // Rotation to apply so this card visually faces its controller on the
    // shared Free Table ( same rotation as their PlayerWidget, see
    // freeTableLayout.ts ) - 0 outside Free Table, or off the shared table.
    // `region` defaults to this card's own region, but callers previewing a
    // drag onto a not-yet-applied destination region can pass that instead.
    facingRotation(region: AnyCardRegion = this.region): number {
        return this.gameState.isFreeTable && region.is.table ?
                (this.controller?.widgetRotation ?? 0)
            :   0
    }
}

export class CryptCard extends Card {
    minionAttrs: MinionAttributes | typeof UNKNOWN_MINION_ATTRS
    vampireAttrs: VampireAttributes | typeof UNKNOWN_VAMPIRE_ATTRS
    isCrypt = true

    constructor(
        public gameId: GameId,
        public oid: CardOid,
        public ownerOid: PlayerOid,
    ) {
        super(gameId, oid, ownerOid)

        // Markers for hidden crypt cards in SCS mode :
        // We know they are vampires, but can't know their attrs at init.
        this.minionAttrs = UNKNOWN_MINION_ATTRS
        this.vampireAttrs = UNKNOWN_VAMPIRE_ATTRS

        // SCS And Ably mode will know the resource from the start,
        // so we can init at creation for them.
        // Client in SCS mode will need to wait to know the card
        this.initMinionAttrs()
    }

    get resource(): CryptCardResource | undefined {
        if (!this.krcgId) {
            return undefined
        }
        const resource = gameResources.cardbase[this.krcgId]
        if (!resource) {
            throw new Error(`Crypt card ${this.krcgId} not found in Card Base`)
        }
        return resource as CryptCardResource
    }

    initMinionAttrs() {
        if (!this.krcgId || !this.resource) {
            return
        }

        const cardResource = this.resource

        if (this.minionAttrs == UNKNOWN_MINION_ATTRS) {
            this.minionAttrs = new MinionAttributes()
            this.minionAttrs.capacity = cardResource.capacity
            this.minionAttrs.disciplines = { ...cardResource.disciplines } // Clone the disciplines object
        }

        if (this.vampireAttrs == UNKNOWN_VAMPIRE_ATTRS) {
            this.vampireAttrs = new VampireAttributes()
            this.vampireAttrs.clan = cardResource.clan
            this.vampireAttrs.sect = cardResource.sect
            this.vampireAttrs.title = cardResource.title
            this.vampireAttrs.vote = TITLE_VOTES[cardResource.title] ?? DEFAULT_CARD_ATTRS.Vote
            this.vampireAttrs.ballot =
                TITLE_BALLOTS[cardResource.title] ?? DEFAULT_CARD_ATTRS.Ballot
        }

        const implementation = CRYPT_CARD_IMPLEMENTATIONS[this.krcgId]
        implementation?.adapt(this)
    }
}

export class LibraryCard extends Card {
    isCrypt = false

    constructor(
        public gameId: GameId,
        public oid: CardOid,
        public ownerOid: PlayerOid,
    ) {
        super(gameId, oid, ownerOid)

        // SCS And Ably mode will know the resource from the start,
        // so we can init at creation for them.
        // Client in SCS mode will need to wait to know the card
        this.initMinionAttrs()
    }

    get resource(): LibraryCardResource | undefined {
        if (!this.krcgId) {
            return undefined
        }
        const resource = gameResources.cardbase[this.krcgId]
        if (!resource) {
            throw new Error(`Library card ${this.krcgId} not found in Card Base`)
        }
        return resource as LibraryCardResource
    }

    // Raw type string, which may hold several types ( e.g. "Action/Combat" ).
    get type() {
        return this.resource?.type
    }

    // All the types of this card
    get types(): LibraryCardType[] {
        return (this.type?.split('/') ?? []) as LibraryCardType[]
    }

    // Shortcuts to check this card's types ( a card can have several )
    get isType() {
        const types = this.types
        return {
            master: types.includes(LibraryCardType.Master),
            action: types.includes(LibraryCardType.Action),
            politicalAction: types.includes(LibraryCardType.PoliticalAction),
            ally: types.includes(LibraryCardType.Ally),
            equipment: types.includes(LibraryCardType.Equipment),
            retainer: types.includes(LibraryCardType.Retainer),
            actionModifier: types.includes(LibraryCardType.ActionModifier),
            reaction: types.includes(LibraryCardType.Reaction),
            combat: types.includes(LibraryCardType.Combat),
            event: types.includes(LibraryCardType.Event),
            conviction: types.includes(LibraryCardType.Conviction),
            power: types.includes(LibraryCardType.Power),
            anyAction: types.some(type => ACTION_TYPES.includes(type)),
        }
    }

    // Verb describing how this card is played as an action ( first action type found )
    get actionVerb(): string | undefined {
        const type = this.actionType
        return type ? ActionVerb[type as keyof typeof ActionVerb] : undefined
    }

    // First action type of this card, which decides the verb. Undefined for a non-action card.
    get actionType(): LibraryCardType | undefined {
        return this.types.find(type => ACTION_TYPES.includes(type))
    }

    // The card's raw cost, keeping the variable "X" as-is ( e.g. "burn X blood" ).
    // Callers that need to spend it must resolve X to a declared value : see
    // resolveCost() in minionActions.ts.
    get bloodCost(): number | 'X' {
        return this.resource?.blood ?? 0
    }

    get poolCost(): number | 'X' {
        return this.resource?.pool ?? 0
    }

    get clan() {
        return this.resource?.clan
    }

    get requirement() {
        return this.resource?.requirement
    }

    get disciplines(): string[] {
        return this.resource?.discipline.split('/') ?? []
    }

    // Stealth granted when the card text opens with e.g. "+1 stealth action",
    // or null when it has no such prefix. Used to infer an action's stealth for
    // the ~4000 cards that have no hand-written implementation. Stealth granted
    // only at inf / sup is ignored for now.
    get textStealth(): number | null {
        const match = this.text.match(/^\s*\+(\d+)\s+stealth\s+action\b/i)
        return match ? Number(match[1]) : null
    }

    // True when the first line of the card text has a "Do Not Replace ..." clause ( "until ...",
    // "as long as ..." ) : the player draws the replacement by hand. The same words further down
    // the text ( e.g. in an effect that refers to another card ) don't count.
    get hasDoNotReplaceClause(): boolean {
        const firstLine = this.text.split('\n')[0]
        return /do not replace/i.test(firstLine)
    }

    initMinionAttrs() {
        if (!this.resource) {
            return
        }

        if (!this.minionAttrs && this.isType.ally) {
            this.minionAttrs = new MinionAttributes()
        }
    }
}

export type Minion = Card & { minionAttrs: MinionAttributes }
export type Vampire = Minion & { vampireAttrs: VampireAttributes }
