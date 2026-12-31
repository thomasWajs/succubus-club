## [1.3.1] - 2026-12-31

Features:
- Handle modifiers on shortcuts ( ctrl alt shift )
- New user preference to use shortcuts on hover instead of buttons
- Change GameRoom config from within the room

Bugfix:
- Fix incorrect french cards
- Handle picked seating in SCS
- Show the correct count of votes casted in the logs

## [1.3.0] - 2026-12-03

Features:
- Internationalization ( cards and screens ) : french, spanish, portuguese
- Handle more "undo" situations

Bugfix:
- In Pupeeter mode : reinstate draw stacks, fix auto-replace
- Highlight reveal buttons in dark mode

## [1.2.0] - 2026-11-30

Features:
- Complete rework of the right column
- Enhanced logs
- Rulings : show linked cards
- Button to bring into play an uncontrolled full vampire
- Button to retro-influence
- Key mapping for +/- pool
- Shareable url to direct join into a game room
- Experimental feature : "Auto-replace card" ( enable in user preferences )

Bugfix:
- Display the change pool dialog under the pool diamond
- Fix "SCS Error: Connection is already in another room"

## [1.1.0] - 2026-11-23

Features:
- New theme : dark mode, which become the default. Legacy still exists as light mode. Can follow the system setting.
- Use svg icons instead of emoji characters
- Filter preco on actually playable ones
- Add a purple counter

Bugfix:
- Pinging a card no longer blur it
- In the logs, a counter on ally is now "life" instead of "blood"

## [1.0.4] - 2026-11-12

Features:
- Touch screen devices basic support
- Improve mobile / screen size detection

## [1.0.3] - 2026-11-04

Features:
- Add "All In favor" and "All Against" in referendum interface
- From a multiplayer game, a button to start a new table
- Enable selection area within stacks

Bugfix:
- Improve text sharpness
- Improve play area rendering with non-grey tabletop background
- Use a more visible "The Edge" placeholder for various backgrounds
- Fix card reordering in a stack ( porto de santos )
- Fix embrace-like "become a vampire" floating action
- Maintain card spacing of dropped cards between regions

## [1.0.2] - 2026-10-30

Features:
- Add V5SN cards

## [1.0.1] - 2026-10-20

Features:
- In SCS, give control of a stack to another player ( 👉 Shroud of Decay )
- Shuffle a subset of stacks ( 👉 Anatole, Prophet of Gehenna )
- Always re-import a stored deck to avoid stale deck lists.

Bugfix:
- Retry card images that fail to load
- Detection of multiple-type cards

## [1.0.0] - 2026-10-02

Features:
- Everything's stable enough to leave beta status !
- SCS: Prevent looking at an ousted player cards
- Change card depth behaviour

Bugfix:
- Improve roles & game rooms stability in the Lobby
- Add scrollbar in the lobby chat within a game room

## [0.13.0] - 2026-09-25

Features:
- Free-Form Table Mode
- Access the main chat from a game room ( in addition to the room chat )
- Automatically delete lapsed availability slots.

Bugfix:
- Prevent role flickering in the game rooms
- Bugfixes and improvements on the Player Availability calendar
- Bot: Prevent double-play of the same action modifier

## [0.12.1] - 2026-09-18

Features:
- Player Availability : Biweekly and monthly recurrence
- Player Availability : Mobile device UI
- Player Availability : Better handling of DST
- Player availability : Warn explicitely on the language
- Date/time in lobby chat

## [0.12.0] - 2026-09-17

Features:
- Social feature : Chat in the main lobby and the game room
- Social feature : Player Availability
- "Aids" renamed to a casual / competitive terminology

Bugfix:
- Improve vote casting overlapping when minions are too close
- Disable residual glow in casual mode
- Hide redundant separators in ActonUsageEditor

## [0.11.0] - 2026-09-11

Features:
- Play minion cards by dropping them on a minion ( actions, modifiers, reaction, combat )
- Action Declaration, with stealth/intercept helpers
- Usage Declaration ( Discipline, Target, X cost )
- Block Declaration
- Referendum interface with vote casting, tallying, and a last call
- Adjust a minion base attributes ( stealth, intercept, bleed, votes )
- Automatic cost payment ( experimental, opt-in )
- Chose/Reveal a secret ( 👉 Game of Malkav, Malkavian Prank, Malkavian Game, Cracking the Wall )
- More shortcuts on cards in the stack viewer
- Option to hide bleed auto target

Bugfix:
- Improve SCS stability
- Hide "Unlock ALl" for spectators

## [0.10.0] - 2026-09-02

Features:
- Migrated SCS to a new home with hopefully 100% uptime
- New judge role with full visibility over the cards
- New aid : display total vote/ballot count near player names.
- Keep minion cards visible in the uncontrolled region
- Refresh an iimported deck

Bugfix:
- Better stability when the lobby is crowded
- In pupeteer mode, deduplicate the opponent's hand in duel
- Lot of small bugfixes

## [0.9.2] - 2026-08-09

Features:
- Control right bar layout
- Smoother "Move To Bottom of Lib" ( 👉 Heart of Nizchetus )

Bugfix:
- Idle kick increased to 2h for ousted players
- Scroll player list in the lobby

## [0.9.1] - 2026-07-20

Features:
- From the log, browse unlocked cards during an unlock all
- A card dropped from hand outside of any play area is now considered played

Bugfix:
- Fix black rectangles replacing cards on lower-end hardware
- Prevent incorrect counters positionning
- Lot of subtle fixes on drag'n'drop

## [0.9.0] - 2026-07-14

Features:
- New Puppeteer mode : load 5 decks and manage each player in turn
- Flip a coin & roll a d6 ( 👉 Malkav cards )
- Quick move from Ash Heap ( 👉 Ashur Tablets )
- Visual notification when passing turn
- Configure a custom tabletop background
- Support VTESDeck import

Bugfix:
- Arrows are redrawn properly when switching focus mode on/off

## [0.8.0] - 2026-07-06

Features:
- Add a new Focus Mode
- Rearrange the stacks under the play area, and make the edge more visible
- Reduce torpor / uncontrolled scale to gain some space
- Rearrange GameTopArea buttons
- Move cards/cardGroups with numpad keys

## [0.7.2] - 2026-06-20

Features:
- Save/Reload games in SCS ( with anti-cheat )
- Delete saved games. Alert on obsolete saved gamed.
- Suggest become a vampire on embraces-like
- Show/Hide hour in logs
- Detect and warn when WebGL is unavailable

Bugfix:
- Correctly determine next player after an oust
- Fix orange counter key binding display
- Fix a lot of corner-case invisible bug

## [0.7.1] - 2026-05-21

Features:
- Add orange counter to manage 2 sources of counters
- SCS has tighter rules in place on the allowed author of actions
- Hide play area of ousted players
- Textual decklists are now imported in-house, which avoids the krcg API roundtrip
- Suggest page reloading when the browser version is not up to date

Bugfix:
- Fix errors araising at end of games because of long history
- Correctly load multiple precon with the same name
- Fix edge-case bugs where the bot could not resume saved games

## [0.7.0] - 2026-05-04

Features:
- Succubus Club Server, Finally !
- Only the owner of a stack can reveal it

Bugfix:
- Archive history to improve performances in late game
- Fix log auto-scroll

## [0.6.3] - 2026-03-30

Bugfix:
- Address game unresponsiveness when history grows large ( at the end of games )

## [0.6.2] - 2026-02-25

Features:
- Add an option at multiplayer game creation to disable aids
- Pin a close up card by clicking it ( helps with looking at rulings )
- Add deck explore to deck history
- Burn from top of library/crypt
- Use 2P rules for the bot

Bugfix:
- Address critical memory issues that slowed everything down in 0.6.1
- Fix timer desync between players
- Prevent log scrolling when not viewing the bottom
- Fix Deck content counting
- Prevent keyboard shortcuts to trigger when updating user preferences
- Don't open pool panel when selecting a target

## [0.6.1] - 2026-01-30

Features:
- Add an option at multiplayer game creation to disable aids
- Pin a close up card by clicking it ( helps with looking at rulings )
- Add deck explore to deck history

Bugfix:
- Prevent log scrolling when not viewing the bottom
- Fix Deck content counting
- Prevent keyboard shortcuts to trigger when updating user preferences
- Don't open pool panel when selecting a target

## [0.6.0] - 2026-01-15

Features:
- Declare an action with a minion
- Seating control in the lobby
- Browse the content of a decklist
- Increase initial player scale
- Track blood / pool in the logs

Bugfix:
- Prevent flipped card names to leak into logs
- Don't glow flipped cards
- Prevent influence on vampires from other players
- Remove the burn button on minions in controlled area

## [0.5.3] - 2025-12-15

Features:
- Change sizing of Ready/Torpor/Uncontrolled areas
- Reorganize context menu with infrequent commands
- Lock/Unlock command
- Invalid decklists is now a warning instead of error

Bugfix:
- Minion are always displayed on top of other cards
- Fix drag over hand and play areas
- Handle timer during reconnection
- Fix Turn counter on oust
- Remove counters when a card leav the play area

## [0.5.2] - 2025-12-09

Features:
- Cards can be pinged
- Shuffle lib/crypt on right click
- Import a deck from Amaranth
- All actions are now cancellable

Bugfix:
- Card grouping is now opt-in instead of automatic
- Fix stealth/intercept for the bot

## [0.5.1] - 2025-12-04

Features:
- Highlight cards usable "during" the current phase
- List connected spectators
- Edit name of an imported deck
- Chose world alignment in preferences
- Enhance card grouping

Bugfix:
- A ton of fixes on drag'n'drop scaling/offset
- "Move to the bottom" works again

## [0.5.0] - 2025-11-27

Features:
- Dedicated UI for 2 players
- User preferences for disabling UI features
- Card grouping in play
- Alignment guides in play
- Highlight cards in hands usable in the current phase
- Animate card lock/unlock

Bugfix:
- Last oust now gives 2 VP
- Cards dragged on lib/crypt now always go on top
- Prevent infinite loop on the bot

## [0.4.1] - 2025-11-17

Features:
- Optionnal 2 hours timer
- Quick reveal a top card
- New command to remove a card from the game
- Alert on conflicting keyboard shortcuts
- Align the tabletop to the right on wide screens

Bugfix:
- Arrows and selection area now works onto the top area

## [0.4.0] - 2025-11-13

Features:
- New interface layout
- User-defined keyboard shortcuts
- Overlay "discard" on cards in hand

Bugfix:
- Fix markers display
- Fix bot stealth & blocking

## [0.3.1] - 2025-11-03

Features:
- Card rulings in the right column
- Spectate a game
- Passwords on game rooms

## [0.3.0] - 2025-10-30

Features:
- Add overlays when pointer is over a card
- Control card scale in play area
- Ensure decklists are valid ( crypt 12+ & lib 60-90)

## [0.2.3] - 2025-10-25

Features:
- Add V5 Sabbat set
- Menu button to leave the game

Bugfix:
- Handle room name with special characters
- More robust resource fetching
- Become a vampire/minion only in ready region

## [0.2.2] - 2025-10-17

Features:
- Connectivity now handled by a realtime messaging server instead of Peer2Peer

## [0.2.1] - 2025-10-07

Features:
- Player target declaration
- Custom markers

Bugfix:
- Discard bot's action modifier
- Blocking the bot work again

## [0.2.0] - 2025-10-06

Features:
- Target declaration

Bugfix:
- Card revelation after a drag outside stack
- Stack scroll and hand reordering when zoomed out
- No pause time for humans in train mode

## [0.1.7] - 2025-10-02

Bugfix:
- Fix base/advanced vampire detection

## [0.1.6] - 2025-09-30

Features:
- Show top/bottom of stack
- Better image caching

Bugfix:
- Don't leak data through logs after a resync
- +/= shortcut for add blood on non-firefox browsers
- Correct bot log ordering

## [0.1.5] - 2025-09-29

Bugfix:
- Fix incorrect behaviour after resync

## [0.1.4] - 2025-09-26

Enhancements on the network code.
Minor bugfixes.

## [0.1.3] - 2025-09-24

Features:
- Vastly improved network code

Bugfix:
- Any card can attempt to block
- Display greater hand size

## [0.1.2] - 2025-09-18

Features:
- Add a head's up to the Manual on first game startup
- Reconnection alert
- Disable camera controls while waiting for a better UX

Bugfix:
- Fix an XSS vulnerability in the chat

## [0.1.1] - 2025-09-16

First fixes after public release :
 - Beta banner
 - Mobile view
 - Add command for "Move to Ash Heap"
 - Quick clean of Top Area for bot play
 - Minor bug fixes

## [0.1.0] - 2025-09-15

Initial beta release.