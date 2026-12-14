/**
 * The game with the rules engine under way ( GameType.Engine ) : the host it talks to, the
 * projection of its table, and what the interface reads from them or answers through them.
 *
 * Kept apart from the main loop ( driver.ts ) so that what the loop depends on ( gestures,
 * interaction ) and what depends on the loop ( the components ) all reach the game through here.
 */

import type { EngineHost } from '@/client/engine/host/host.ts'
import type { Projection } from '@/client/engine/projection/projection.ts'
import type { OptionView, TableView, Target, ZoneRef } from '@/client/engine/api.ts'
import type {
    EngineAnswer,
    EngineCardOption,
    EngineDeferred,
    EngineOut,
    EngineLayout,
    EngineRepeat,
    EngineRoles,
} from '@/client/engine/types.ts'
import { computed, ref, shallowRef } from 'vue'
import { Card } from '@/shared/model/Card.ts'
import { Player } from '@/shared/model/Player.ts'
import { AnyCardRegion, CardOid } from '@/shared/types/model.ts'
import { useCoreStore } from '@/client/store/core.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { useEngineSettingsStore } from '@/client/store/engineSettings.ts'
import { type EnginePrompting, samePrompting } from '@/client/engine/prompting.ts'
import { abilityBlood, onCardLabel } from '@/client/engine/optionKinds.ts'
import { engineShownPending } from '@/client/engine/heldPending.ts'

export type EngineSession = {
    host: EngineHost
    projection: Projection
    // Answers the decision asked, set while the user is
    answer: ((answer: EngineAnswer) => void) | null
    // Ends the wait for that answer, when the game is left before it comes
    cancel: (() => void) | null
    repeat: EngineRepeat | null
    deferred: EngineDeferred | null
    // The region of the search panel the engine opened
    searchOpened: string | null
    // The decision of the last step taken in, or the one before the decision an undo went back
    // to : what a step tells is logged with it
    decision: number | null
    // The undos of the game so far, and the one whose way back the steps told now are, until the
    // user decides again
    undos: number
    undoes: number | null
    // Where the cards in play were and how the hand was ordered before a page refresh, put back once
    // the game is replayed
    restore: EngineLayout | null
    // A step that plays a card from the hand, not shown yet : see playsFromHand
    held: EngineOut | null
    // Ends that wait, set while the game waits
    release: (() => void) | null
    // The user asked for the undo while the game waits : it ends the wait, and the decision before
    // the next one is taken back
    undoAsked: boolean
    // The table of the last step taken in
    view: TableView | null
    // The combat or the referendum that ended while its action went on, as it stood at its end : what
    // the pause at the end of that action shows ( see driver's sceneAtEnd )
    endedScene: TableView | null
    // How the engine prompts the user's seat : told again when the user's settings are not it
    // ( see driver's applyPrompting )
    prompting: EnginePrompting
}

// Which session is under way : a change of it is seen by what reads engineSession()
const session = shallowRef<EngineSession | null>(null)
let projecting = false
// Stops keeping the cards' coordinates for a page refresh
let unwatchPage: VoidFunction | null = null

// Counts the changes of the projection, which Vue can't see ( the session itself is a ref ). What
// the interface computes from it reads it through engineSession(), so it is computed again after
// each change
const revision = ref(0)

export function engineSession(): EngineSession | null {
    void revision.value
    return session.value
}

// Closes a game : its host, and the wait for an answer that would otherwise never end, keeping the
// game and its main loop alive
function closeSession(closed: EngineSession | null) {
    closed?.host.close()
    closed?.cancel?.()
}

// The server knows no coordinates, and keeps the hand in its own order : the cards in play and the
// order of the hand are kept in the browser as the page goes, to be put back as the user left them
// when the game is joined again
function watchPage(current: EngineSession) {
    unwatchPage?.()
    const save = () => {
        // Not while the table is still being rebuilt : it would replace the positions it waits for
        if (useCoreStore().gameStateIsReady) {
            current.host.rememberLayout(current.projection.layout())
        }
    }
    window.addEventListener('pagehide', save)
    unwatchPage = () => window.removeEventListener('pagehide', save)
}

// Starts a game, closing the one under way. `restore` : what the user had arranged, for a game
// taken back
export function engineStartSession(
    host: EngineHost,
    projection: Projection,
    restore: EngineLayout | null = null,
): EngineSession {
    closeSession(session.value)
    const started: EngineSession = {
        host,
        projection,
        answer: null,
        cancel: null,
        repeat: null,
        deferred: null,
        searchOpened: null,
        decision: null,
        undos: 0,
        undoes: null,
        restore,
        held: null,
        release: null,
        undoAsked: false,
        view: null,
        endedScene: null,
        prompting: host.joinedPrompting,
    }
    session.value = started
    watchPage(started)
    useEngineStore().$reset()
    return started
}

export function engineStopSession() {
    closeSession(session.value)
    unwatchPage?.()
    unwatchPage = null
    session.value = null
    useEngineStore().$reset()
}

// Runs what brings the table to the engine's, which is not a move of the user's
export function engineWhileProjecting(run: () => void) {
    projecting = true
    try {
        run()
    } finally {
        projecting = false
        revision.value++
    }
}

export function engineIsProjecting(): boolean {
    return projecting
}

/** Answers **/

export function engineChooseOption(index: number, card?: number) {
    const option = useEngineStore().pending?.options.find(o => o.index == index)
    if (option?.kind == 'name_card' && card === undefined) {
        return
    }
    session.value?.answer?.({ index, card })
}

export function engineGetPassOption(): OptionView | undefined {
    return useEngineStore().pending?.options.find(option => option.kind == 'pass')
}

export function enginePass() {
    const pass = engineGetPassOption()
    if (pass) {
        engineChooseOption(pass.index)
    }
}

// The game goes on after the wait at the end of an action ( holdScene )
export function engineContinue() {
    session.value?.release?.()
}

// The user changed how the engine prompts them : the decision pending is asked again under it, any
// other applies as the next one comes ( see driver's applyPrompting )
export function engineSettingsChanged() {
    const held = session.value?.prompting
    if (
        useEngineStore().pending &&
        held &&
        !samePrompting(held, useEngineSettingsStore().prompting)
    ) {
        session.value?.answer?.({ settings: true })
    }
}

function isPath(option: OptionView): boolean {
    return option.kind == 'follow_path'
}

// The options of a decision with the paths a Sabbat vampire may follow set aside, when the user
// declined them for this game. Not when nothing else would be left to answer
export function engineSetAsidePaths(options: OptionView[]): {
    options: OptionView[]
    paths: OptionView[]
} {
    const others = options.filter(option => !isPath(option))
    return useEngineStore().pathsDeclined && others.length > 0 ?
            { options: others, paths: options.filter(isPath) }
        :   { options, paths: [] }
}

// The user declines the paths until the end of the game, or is offered them again : the decision
// pending changes with it
export function engineDeclinePaths(declined: boolean) {
    const engine = useEngineStore()
    engine.pathsDeclined = declined
    const { pending } = engine
    if (!pending) {
        return
    }
    const all = [...pending.options, ...pending.paths].sort((a, b) => a.index - b.index)
    const split = engineSetAsidePaths(all)
    // A path being chosen is no more, or not yet, one of the options
    engine.staging = null
    pending.options = split.options
    pending.paths = split.paths
}

// The user's last decision taken back : the one asked, or when the game waits at the end of an
// action, the one before the decision that comes next
export function engineUndoStep() {
    const engine = useEngineStore()
    if (engine.holding) {
        if (engine.holdUndo && session.value) {
            session.value.undoAsked = true
            session.value.release?.()
        }
        return
    }
    if (engine.pending?.undo) {
        session.value?.answer?.({ undo: true })
    }
}

export function engineAllocate(amounts: number[]) {
    if (useEngineStore().pending?.allocation) {
        session.value?.answer?.({ amounts })
    }
}

export function engineVoteAll(favor: boolean) {
    if (useEngineStore().pending?.votes) {
        session.value?.answer?.({ favor })
    }
}

/** The table the engine's ids name **/

export function engineCard(copy: number | null | undefined): Card | undefined {
    return engineSession()?.projection.card(copy)
}

export function engineTarget(target: Target | null | undefined): Card | Player | undefined {
    return engineSession()?.projection.target(target)
}

export function engineRoles(option: OptionView): EngineRoles {
    return engineSession()?.projection.roles(option) ?? {}
}

export function engineOptionCards(option: OptionView): Card[] {
    const liveSession = engineSession()
    if (!liveSession) {
        return []
    }
    const { card, minion, actor, target } = liveSession.projection.roles(option)
    return [card, minion, actor, target instanceof Card ? target : undefined].filter(
        (card): card is Card => card !== undefined,
    )
}

// The cards the options of a hand card's own name, by kind : read once for every card in hand,
// and only through the options of those kinds ( finding a card of an option scans the table )
const handOffers = computed(() => {
    const burnForVote = new Set<CardOid>()
    const bottom = new Set<CardOid>()
    const discard = new Set<CardOid>()
    for (const option of useEngineStore().pending?.options ?? []) {
        const offered =
            option.kind == 'burn_for_vote' ? burnForVote
            : option.kind == 'bottom' ? bottom
            : option.kind == 'discard' ? discard
            : undefined
        for (const card of offered ? engineOptionCards(option) : []) {
            offered?.add(card.oid)
        }
    }
    return { burnForVote, bottom, discard }
})

export function engineHandOffers(card: Card): {
    burnForVote: boolean
    bottom: boolean
    discard: boolean
} {
    const { burnForVote, bottom, discard } = handOffers.value
    return {
        burnForVote: burnForVote.has(card.oid),
        bottom: bottom.has(card.oid),
        discard: discard.has(card.oid),
    }
}

// The cards an ability moves blood onto, or off ( a Blood Doll on a vampire ) : read once for every
// card in play, as matchGesture reads them for a change of blood
const bloodMovers = computed(() => {
    const onto = new Set<CardOid>()
    const off = new Set<CardOid>()
    for (const option of useEngineStore().pending?.options ?? []) {
        const blood = abilityBlood(option)
        if (blood) {
            const cards = blood > 0 ? onto : off
            for (const card of engineOptionCards(option)) {
                cards.add(card.oid)
            }
        }
    }
    return { onto, off }
})

// Whether the + ( amount > 0 ) or - of this card would be taken : an ability moves blood that way
// on it. Not on an uncontrolled vampire : its influence and retro buttons are its own
export function engineCanChangeBlood(card: Card, amount: number): boolean {
    const { onto, off } = bloodMovers.value
    return !card.isIn.uncontrolled && (amount > 0 ? onto : off).has(card.oid)
}

// The uncontrolled vampires the engine lets influence, retro, or bring into play
const influenceable = computed(() => {
    const vampires = new Set<CardOid>()
    for (const option of engineShownPending()?.options ?? []) {
        const vampire =
            (
                option.kind == 'transfer' ||
                option.kind == 'influence_out' ||
                option.kind == 'transfer_back'
            ) ?
                engineRoles(option).card
            :   undefined
        if (vampire) {
            vampires.add(vampire.oid)
        }
    }
    return vampires
})

export function engineCanInfluence(card: Card): boolean {
    return influenceable.value.has(card.oid)
}

// The minions the engine lets block now : read once for every card, as for the change of blood
const blockers = computed(() => {
    const minions = new Set<CardOid>()
    for (const option of useEngineStore().pending?.options ?? []) {
        const [minion] = option.kind == 'declare_block' ? engineOptionCards(option) : []
        if (minion) {
            minions.add(minion.oid)
        }
    }
    return minions
})

export function engineCanBlock(card: Card): boolean {
    return blockers.value.has(card.oid)
}

export function engineZoneRegion(zone: ZoneRef | null | undefined): AnyCardRegion | undefined {
    const liveSession = engineSession()
    if (!liveSession || !zone) {
        return undefined
    }
    const player = liveSession.projection.player(zone.seat)
    return (
        zone.zone == 'library' ? player.library
        : zone.zone == 'ash_heap' ? player.ashHeap
        : zone.zone == 'crypt' ? player.crypt
        : zone.zone == 'research' || zone.zone == 'uncontrolled' ? player.uncontrolled
        : player.hand
    )
}

export function engineAlikeCards(card: Card): Card[] {
    return engineSession()?.projection.alike(card) ?? [card]
}

export function engineCardOptions(): EngineCardOption[] {
    const pending = useEngineStore().pending
    if (!engineSession() || !pending) {
        return []
    }
    return pending.options.flatMap(option => {
        const label = onCardLabel(option)
        const card = label ? engineOptionCards(option)[0] : undefined
        return label && card ? [{ card, option, label }] : []
    })
}
