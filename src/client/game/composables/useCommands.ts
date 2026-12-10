import { reactive } from 'vue'
import { gameMutations } from '@/shared/state/gameMutations.ts'
import Phaser from 'phaser'
import { useGameBusStore } from '@/client/store/bus.ts'
import { useGameStateStore } from '@/client/store/gameState.ts'
import { usePlayersStore } from '@/client/state/players.ts'
import { TurnSequence } from '@/shared/const/model.ts'
import { Card, CounterColor, LibraryCard } from '@/shared/model/Card.ts'
import { resetCamera } from '@/client/game/camera.ts'
import { useHistoryStore } from '@/client/store/history.ts'
import { useCoreStore } from '@/client/store/core.ts'
import { ALL_PLAYERS } from '@/shared/types/state.ts'
import { startTargetDeclaration } from '@/client/game/declaration.ts'
import { undoLastAction } from '@/client/state/gameMutations.ts'
import { GRID_SIZE } from '@/shared/const/game.ts'
import { t } from '@/client/i18n/index.ts'
import { term } from '@/client/i18n/terms.ts'
import { useEngineStore } from '@/client/store/engine.ts'
import { engineCanDiscard, engineCanMoveToBottom } from '@/client/engine/dispatch.ts'
import {
    engineCanChangeBlood,
    engineCanInfluence,
    engineGetPassOption,
    enginePass,
    engineUndoStep,
} from '@/client/engine/session.ts'
import KeyCodes = Phaser.Input.Keyboard.KeyCodes

const KEYCODE_EQUALS_PLUS_FIREFOX = 61
const KEYCODE_PLUS = 171
const KEYCODE_MINUS_FIREFOX = 173

export type Command = {
    name: string // The technical name
    label?: () => string // Verbose label for users, in the language of the interface
    repr: string // The string to represent this key in the UI
    defaultRepr: string // The default repr
    keyCodes: number[] // Array of Phaser.Input.Keyboard.KeyCodes
    alt?: boolean // Only triggers while Alt is held (and never triggers with Alt otherwise)
    isDisabled: () => boolean
    trigger: VoidFunction
    cardAction: (card: Card) => void
    onKeyDown: VoidFunction
    onKeyUp?: VoidFunction
}
type Commands = Record<string, Command>

let commands: Commands | null = null

function createCommands(): Commands {
    const core = useCoreStore()
    const gameBus = useGameBusStore()
    const gameState = useGameStateStore()
    const players = usePlayersStore()

    // Initialize shortcuts object if it doesn't exist
    if (!core.userProfile.preferences.keyBindings) {
        core.userProfile.preferences.keyBindings = {}
    }
    const keyBindings = core.userProfile.preferences.keyBindings

    function createCommand(command: Partial<Command>): Command {
        const keyBinding = keyBindings[command.name ?? '']
        const custom: Partial<Command> = {}
        if (keyBinding) {
            custom.repr = keyBinding.repr
            custom.keyCodes = [keyBinding.keyCode]
        }

        return {
            name: '',
            repr: '',
            defaultRepr: command.repr ?? '',
            keyCodes: [],
            isDisabled: () => false,
            trigger: () => {
                throw new Error('trigger must be overridden')
            },
            cardAction: () => {
                throw new Error('cardAction must be overridden')
            },
            onKeyDown: () => {
                command.trigger?.()
            },
            ...command,
            ...custom,
        }
    }

    function createCardCommand(
        command: Partial<Command> & { cardAction: (card: Card) => void },
    ): Command {
        return createCommand({
            isDisabled: () => {
                return !gameBus.selectedCards.length
            },
            trigger: () => {
                gameBus.selectedCards.forEach(card => command.cardAction(card))
            },
            ...command,
        })
    }

    // Blood of the selected cards, + (amount > 0) or -. With the rules engine, only a card whose
    // ability moves blood that way can have it moved
    function isBloodDisabled(amount: number) {
        return (
            !gameBus.selectedCards.length ||
            (gameState.isEngine &&
                !gameBus.selectedCards.some(card => engineCanChangeBlood(card, amount)))
        )
    }

    // A move of the selected cards out of the hand. With the rules engine, only a card of the hand
    // that the decision lets move that way
    function isHandMoveDisabled(engineCan: (card: LibraryCard) => boolean) {
        return (
            !gameBus.selectedCards.length ||
            (gameState.isEngine &&
                !gameBus.selectedCards.some(
                    card => card.isIn.hand && card instanceof LibraryCard && engineCan(card),
                ))
        )
    }

    // Gain (amount > 0) or burn (amount < 0) a counter of the given color.
    // The command name is part of the user's saved key bindings : keep it stable.
    function createCounterCommand(
        color: CounterColor,
        amount: 1 | -1,
        key: 'G' | 'H' | 'B' | 'N' | 'J' | 'K',
    ): Command {
        const verb = amount > 0 ? 'Gain' : 'Burn'
        const colorName = color.charAt(0).toUpperCase() + color.slice(1)
        return createCardCommand({
            name: `${verb}${colorName}Counter`,
            label: () =>
                t(amount > 0 ? 'commands.gainCounter' : 'commands.burnCounter', {
                    color: t(`contextMenu.counterColor.${color}`),
                }),
            repr: key,
            keyCodes: [KeyCodes[key]],
            cardAction: (card: Card) => {
                gameMutations.changeCounter.actSelf({ card, color, amount })
            },
        })
    }

    function createMoveCommand(dx: number, dy: number, command: Partial<Command>): Command {
        return createCommand({
            isDisabled: () => !gameBus.selectedCards.some(card => card.isIn.play),
            trigger: () => {
                // Direct selection + group members, restricted to play-area cards
                const groupCards = gameBus.indirectSelectedCards.map(oid => gameState.cards[oid])
                const cards = [...gameBus.selectedCards, ...groupCards].filter(c => c?.isIn.play)

                // Sort by movement direction so Card.setCoordinates() overlap-avoidance
                // doesn't bump a card into a cell still occupied by an unmoved card.
                // (Same heuristic as CardGO.vue dispatchDragEvent.)
                cards.sort((a, b) => {
                    const xDelta = (b.x - a.x) * (dx >= 0 ? 1 : -1)
                    const yDelta = (b.y - a.y) * (dy >= 0 ? 1 : -1)
                    return yDelta * 10000 + xDelta
                })

                for (const card of cards) {
                    gameMutations.moveCard.actSelf({ card, x: card.x + dx, y: card.y + dy })
                }
            },
            ...command,
        })
    }

    function createGoToPhaseCommand(keyCodes: number[], index: number) {
        return createCommand({
            name: `GoToPhase-${TurnSequence[index]}`,
            label: () => t('commands.goToPhase', { phase: term('phase', TurnSequence[index]) }),
            repr: index.toString(),
            keyCodes,
            isDisabled: () => {
                return gameState.isEngine || gameState.turnPhaseIndex == index
            },
            trigger: () => {
                gameMutations.goToTurnPhase.actSelf({ index })
            },
        })
    }

    return reactive({
        AdvanceTurn: createCommand({
            name: 'AdvanceTurn',
            label: () => t('commands.advanceTurn'),
            repr: '↵',
            keyCodes: [KeyCodes.ENTER],
            isDisabled: () => {
                return gameState.isEngine || !!gameState.action || !!gameState.combat
            },
            trigger: () => {
                gameMutations.goToTurn.actSelf({ index: gameState.turnNumber + 1 })
            },
        }),
        BackTurn: createCommand({
            isDisabled: () => {
                return (
                    gameState.isEngine ||
                    gameState.turnNumber == 1 ||
                    !!gameState.action ||
                    !!gameState.combat
                )
            },
            trigger: () => {
                gameMutations.goToTurn.actSelf({ index: gameState.turnNumber - 1 })
            },
        }),

        AdvanceTurnPhase: createCommand({
            name: 'AdvanceTurnPhase',
            label: () => t('commands.nextPhase'),
            repr: '→',
            keyCodes: [KeyCodes.RIGHT, KeyCodes.SPACE],
            isDisabled: () => {
                if (gameState.isEngine) {
                    return !engineGetPassOption()
                } else {
                    return (
                        gameState.turnPhaseIndex >= TurnSequence.length - 1 ||
                        !!gameState.action ||
                        !!gameState.combat
                    )
                }
            },
            trigger: () => {
                if (gameState.isEngine) {
                    enginePass()
                } else {
                    gameMutations.goToTurnPhase.actSelf({ index: gameState.turnPhaseIndex + 1 })
                }
            },
        }),
        BackTurnPhase: createCommand({
            name: 'BackTurnPhase',
            label: () => t('commands.previousPhase'),
            repr: '←',
            keyCodes: [KeyCodes.LEFT],
            isDisabled: () => {
                return (
                    gameState.isEngine ||
                    gameState.turnPhaseIndex == 0 ||
                    !!gameState.action ||
                    !!gameState.combat
                )
            },
            trigger: () => {
                gameMutations.goToTurnPhase.actSelf({ index: gameState.turnPhaseIndex - 1 })
            },
        }),

        GoToUnlock: createGoToPhaseCommand([KeyCodes.ONE], 0),
        GoToMaster: createGoToPhaseCommand([KeyCodes.TWO], 1),
        GoToMinion: createGoToPhaseCommand([KeyCodes.THREE], 2),
        GoToInfluence: createGoToPhaseCommand([KeyCodes.FOUR], 3),
        GoToDiscard: createGoToPhaseCommand([KeyCodes.FIVE], 4),

        MoveCardUp: createMoveCommand(0, -GRID_SIZE, {
            name: 'MoveCardUp',
            label: () => t('commands.moveCardUp'),
            repr: 'Numpad8',
            keyCodes: [KeyCodes.NUMPAD_EIGHT],
        }),
        MoveCardDown: createMoveCommand(0, GRID_SIZE, {
            name: 'MoveCardDown',
            label: () => t('commands.moveCardDown'),
            repr: 'Numpad2',
            keyCodes: [KeyCodes.NUMPAD_TWO],
        }),
        MoveCardLeft: createMoveCommand(-GRID_SIZE, 0, {
            name: 'MoveCardLeft',
            label: () => t('commands.moveCardLeft'),
            repr: 'Numpad4',
            keyCodes: [KeyCodes.NUMPAD_FOUR],
        }),
        MoveCardRight: createMoveCommand(GRID_SIZE, 0, {
            name: 'MoveCardRight',
            label: () => t('commands.moveCardRight'),
            repr: 'Numpad6',
            keyCodes: [KeyCodes.NUMPAD_SIX],
        }),

        DrawCrypt: createCommand({
            name: 'DrawCrypt',
            label: () => t('commands.drawCrypt'),
            repr: 'C',
            keyCodes: [KeyCodes.C],
            isDisabled: () => {
                return players.selfPlayer?.crypt.isEmpty ?? true
            },
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.drawCrypt.actSelf({ player: players.selfPlayer })
            },
        }),
        DrawLib: createCommand({
            name: 'DrawLib',
            label: () => t('commands.drawLibrary'),
            repr: 'D',
            keyCodes: [KeyCodes.D],
            isDisabled: () => {
                return players.selfPlayer?.library.isEmpty ?? true
            },
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.drawLibrary.actSelf({ player: players.selfPlayer })
            },
        }),

        GainBlood: createCardCommand({
            name: 'GainBlood',
            label: () => t('commands.gainBlood'),
            repr: '+',
            keyCodes: [
                KeyCodes.PLUS,
                KeyCodes.NUMPAD_ADD,
                KEYCODE_PLUS,
                KEYCODE_EQUALS_PLUS_FIREFOX,
            ],
            isDisabled: () => isBloodDisabled(1),
            cardAction: (card: Card) => {
                gameMutations.changeBlood.actSelf({
                    card,
                    amount: 1,
                })
            },
        }),
        BurnBlood: createCardCommand({
            name: 'BurnBlood',
            label: () => t('commands.burnBlood'),
            repr: '-',
            // Six is for azerty keyboards, because I'm French 🙃
            keyCodes: [
                KeyCodes.NUMPAD_SUBTRACT,
                KeyCodes.MINUS,
                KEYCODE_MINUS_FIREFOX,
                KeyCodes.SIX,
            ],
            isDisabled: () => isBloodDisabled(-1),
            cardAction: (card: Card) => {
                gameMutations.changeBlood.actSelf({
                    card,
                    amount: -1,
                })
            },
        }),

        // Same keys as blood, with Alt held. Alt (not Shift) because on AZERTY keyboards
        // the plus sign already requires Shift.
        GainPool: createCommand({
            name: 'GainPool',
            label: () => t('commands.gainPool'),
            repr: 'Alt +',
            alt: true,
            keyCodes: [
                KeyCodes.PLUS,
                KeyCodes.NUMPAD_ADD,
                KEYCODE_PLUS,
                KEYCODE_EQUALS_PLUS_FIREFOX,
            ],
            isDisabled: () => !players.selfPlayer,
            trigger: () => {
                if (players.selfPlayer) {
                    gameMutations.changePool.actSelf({ player: players.selfPlayer, amount: 1 })
                }
            },
        }),
        BurnPool: createCommand({
            name: 'BurnPool',
            label: () => t('commands.burnPool'),
            repr: 'Alt -',
            alt: true,
            keyCodes: [
                KeyCodes.NUMPAD_SUBTRACT,
                KeyCodes.MINUS,
                KEYCODE_MINUS_FIREFOX,
                KeyCodes.SIX,
            ],
            isDisabled: () => !players.selfPlayer,
            trigger: () => {
                if (players.selfPlayer) {
                    gameMutations.changePool.actSelf({ player: players.selfPlayer, amount: -1 })
                }
            },
        }),

        GainGreenCounter: createCounterCommand('green', 1, 'G'),
        BurnGreenCounter: createCounterCommand('green', -1, 'H'),

        GainOrangeCounter: createCounterCommand('orange', 1, 'B'),
        BurnOrangeCounter: createCounterCommand('orange', -1, 'N'),

        GainPurpleCounter: createCounterCommand('purple', 1, 'J'),
        BurnPurpleCounter: createCounterCommand('purple', -1, 'K'),
        Influence: createCardCommand({
            name: 'Influence',
            label: () => t('commands.influence'),
            repr: 'I',
            keyCodes: [KeyCodes.I],
            isDisabled: () => {
                return !gameBus.selectedCards.some(
                    card =>
                        card.isIn.uncontrolled && (!gameState.isEngine || engineCanInfluence(card)),
                )
            },
            cardAction: (card: Card) => {
                if (card.canBeInfluenced() && card.controller == players.selfPlayer) {
                    gameMutations.influence.actSelf({
                        card,
                        amount: 1,
                    })
                }
            },
        }),
        // The inverse of Influence : blood back to the pool
        Retro: createCardCommand({
            name: 'Retro',
            label: () => t('commands.retro'),
            isDisabled: () => {
                return (
                    gameBus.selectedCards.filter(card => card.isIn.uncontrolled && card.blood > 0)
                        .length == 0
                )
            },
            cardAction: (card: Card) => {
                if (
                    card.canBeInfluenced() &&
                    card.controller == players.selfPlayer &&
                    card.blood > 0
                ) {
                    gameMutations.influence.actSelf({
                        card,
                        amount: -1,
                    })
                }
            },
        }),

        TakeControl: createCardCommand({
            name: 'TakeControl',
            label: () => t('commands.takeControl'),
            isDisabled: () => {
                return (
                    gameBus.selectedCards.filter(card => card.controller != players.selfPlayer)
                        .length == 0
                )
            },
            cardAction: (card: Card) => {
                if (players.selfPlayer && card.controller != players.selfPlayer) {
                    gameMutations.takeControl.actSelf({
                        card,
                        controller: players.selfPlayer,
                    })
                }
            },
        }),

        InvertLock: createCardCommand({
            name: 'InvertLock',
            label: () => t('commands.invertLock'),
            repr: 'L',
            keyCodes: [KeyCodes.L],
            // With the rules engine, the engine locks and unlocks
            isDisabled: () => gameState.isEngine || !gameBus.selectedCards.length,
            cardAction: (card: Card) => {
                gameMutations.setLock.actSelf({
                    card,
                    newValue: !card.isLocked,
                })
            },
        }),

        Flip: createCardCommand({
            name: 'Flip',
            label: () => t('commands.flip'),
            repr: 'F',
            keyCodes: [KeyCodes.F],
            cardAction: (card: Card) => {
                gameMutations.setFlip.actSelf({
                    card,
                    newValue: !card.isFlipped,
                })
            },
        }),

        UnlockAll: createCommand({
            name: 'UnlockAll',
            label: () => t('commands.unlockAll'),
            repr: 'U',
            keyCodes: [KeyCodes.U],
            isDisabled: () => gameState.isEngine,
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.unlockAll.actSelf({
                    player: players.selfPlayer,
                })
            },
        }),

        DiscardAtRandom: createCommand({
            name: 'DiscardAtRandom',
            label: () => t('commands.discardAtRandom'),
            repr: 'R',
            keyCodes: [KeyCodes.R],
            isDisabled: () => {
                return players.selfPlayer?.hand.isEmpty ?? true
            },
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.discardAtRandom.actSelf({
                    card: players.selfPlayer.hand.getRandomCard(),
                })
            },
        }),

        // Named "Cancel" in the saved key bindings
        Cancel: createCommand({
            name: 'Cancel',
            label: () => t('commands.undo'),
            repr: '⟵',
            keyCodes: [KeyCodes.BACKSPACE],
            isDisabled: () => {
                if (gameState.isEngine) {
                    return !useEngineStore().pending?.undo
                } else {
                    return !useHistoryStore().nextCancellableMutation
                }
            },
            trigger: () => {
                if (gameState.isEngine) {
                    engineUndoStep()
                } else {
                    undoLastAction()
                }
            },
        }),

        MoveToAshHeap: createCardCommand({
            name: 'MoveToAshHeap',
            label: () => t('commands.moveToAshHeap'),
            repr: 'A',
            keyCodes: [KeyCodes.A],
            // With the rules engine, only a card of the hand the decision lets discard
            isDisabled: () => isHandMoveDisabled(engineCanDiscard),
            cardAction: (card: Card) => {
                if (!card.isIn.ashHeap && !card.isIn.removed) {
                    gameMutations.moveCardToRegion.actSelf({
                        card,
                        fromCardRegion: card.region,
                        toCardRegion: card.owner.ashHeap,
                        position: 0,
                    })
                }
            },
        }),

        MoveToLibBottom: createCardCommand({
            name: 'MoveToLibBottom',
            label: () => t('commands.moveToLibBottom'),
            repr: 'Q',
            keyCodes: [KeyCodes.Q],
            isDisabled: () => isHandMoveDisabled(engineCanMoveToBottom),
            cardAction: (card: Card) => {
                if (players.selfPlayer && !card.isCrypt) {
                    gameMutations.moveToBottom.actSelf({
                        card,
                        toCardRegion: players.selfPlayer.library,
                    })
                }
            },
        }),

        RemoveFromGame: createCardCommand({
            name: 'RemoveFromGame',
            label: () => t('commands.removeFromGame'),
            repr: 'END',
            keyCodes: [KeyCodes.END],
            cardAction: (card: Card) => {
                if (!card.isIn.removed) {
                    gameMutations.moveCardToRegion.actSelf({
                        card,
                        fromCardRegion: card.region,
                        toCardRegion: card.owner.removed,
                        position: 0,
                    })
                }
            },
        }),

        QuickReveal: createCardCommand({
            name: 'QuickReveal',
            cardAction: (card: Card) => {
                if (card.isIn.library || card.isIn.crypt) {
                    gameMutations.reveal.actSelf({
                        target: card,
                        viewer: ALL_PLAYERS,
                    })

                    setTimeout(() => {
                        gameMutations.reveal.actSelf({
                            target: card,
                            viewer: ALL_PLAYERS,
                        })
                    }, 500)
                }
            },
        }),

        ResetCamera: createCommand({
            keyCodes: [KeyCodes.M],
            trigger: () => {
                resetCamera()
            },
        }),

        DeclareTarget: createCardCommand({
            name: 'DeclareTarget',
            label: () => t('commands.declareTarget'),
            repr: 'T',
            keyCodes: [KeyCodes.T],
            // The engine ignores the declared targets : no arrows in an engine game
            isDisabled: () => {
                return gameState.isEngine || gameBus.selectedCards.length > 1
            },
            cardAction: startTargetDeclaration,
        }),

        ClearDeclaredTargets: createCommand({
            name: 'ClearDeclaredTargets',
            label: () => t('commands.clearTargets'),
            repr: 'X',
            keyCodes: [KeyCodes.X],
            isDisabled: () => {
                return gameState.isEngine || gameState.targetDeclarations.length == 0
            },
            trigger: () => {
                gameMutations.UI_changeTargetDeclaration.actSelf({ targetDeclarations: [] })
            },
        }),

        DecreaseScale: createCommand({
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.UI_changeScale.actSelf({
                    player: players.selfPlayer,
                    scale: players.selfPlayer.scale - 0.1,
                })
            },
        }),

        FocusMode: createCommand({
            name: 'FocusMode',
            label: () => t('commands.focusMode'),
            repr: 'F8',
            keyCodes: [KeyCodes.F8],
            trigger: () => {
                gameBus.toggleFocusMode()
            },
        }),

        IncreaseScale: createCommand({
            trigger: () => {
                if (!players.selfPlayer) {
                    return
                }
                gameMutations.UI_changeScale.actSelf({
                    player: players.selfPlayer,
                    scale: players.selfPlayer.scale + 0.1,
                })
            },
        }),

        PingCard: createCardCommand({
            name: 'PingCard',
            label: () => t('commands.pingCard'),
            repr: 'P',
            keyCodes: [KeyCodes.P],
            cardAction: (card: Card) => {
                gameMutations.UI_pingCard.actSelf({
                    card,
                })
            },
        }),

        ZoomCard: createCommand({
            name: 'ZoomCard',
            label: () => t('commands.zoomCard'),
            repr: 'Z',
            keyCodes: [KeyCodes.Z],
            onKeyDown: () => {
                gameBus.zoomHoveredCard = true
            },
            onKeyUp: () => {
                gameBus.zoomHoveredCard = false
            },
        }),
    })
}

export function updateCommands() {
    if (commands) {
        Object.assign(commands, createCommands())
    }
}

export function useCommands(): Commands {
    if (!commands) {
        commands = createCommands()
    }
    return commands
}
