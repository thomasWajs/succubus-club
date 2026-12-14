/*
Interesting dimensions to keep in mind :
CARD_HEIGHT * CARD_IN_PLAY_SCALE / GRID_SIZE = 10
CARD_WIDTH * CARD_IN_PLAY_SCALE / GRID_SIZE = 7.16

But we set default player scale to 1.2, so :
CARD_HEIGHT * CARD_IN_PLAY_SCALE * DEFAULT_PLAYER_SCALE / GRID_SIZE = 12
CARD_WIDTH * CARD_IN_PLAY_SCALE DEFAULT_PLAYER_SCALE / GRID_SIZE = 7.16

So a card in play take exactly 12 grid cells in height, and ~8.5 cells in width (9 with some spacing ).
This allows to align nicely the cards side by side on the y axis,
and have a gap between them in the x axis.
 */

/**
 * Base constants
 */

export const BLACK = 'rgb(0,0,0)'
export const WHITE = 'rgb(255,255,255)'

export const OPAQUE_ALPHA = 255

// Font of the numbers drawn on the canvas ( counters, pool, card counts, costs ). Verdana digits
// render poorly, so these keep the Phaser default look. Written with a fallback so that it is not
// equal to Phaser's default 'Courier' : the other texts get the UI font ( see textFont.ts ), a text
// with any other family keeps its own
export const NUMBER_FONT_FAMILY = 'Courier, monospace'

export const HD_WIDTH = 1920
export const HD_HEIGHT = 1080

export const DEFAULT_GLOW_INNER_STRENGTH = 0
export const DEFAULT_GLOW_OUTER_STRENGTH = 2

export const HIGHLIGHT_YELLOW = 'rgb(255,200,80)'

/**
 * Card in play
 */

export const CARD_HEIGHT = 500
export const CARD_WIDTH = 358

export const CARD_IN_PLAY_BASE_SCALE = 0.2
export const CARD_IN_STACK_SCALE = 0.15
export const CARD_IN_HAND_SCALE = 0.4
export const DEFAULT_PLAYER_SCALE = 1.2

export const CARD_DRAGGING_ALPHA = 0.7

export const CARD_OUTLINE_THICKNESS = 2
export const CARD_OUTLINE_COLOR_HOVER = HIGHLIGHT_YELLOW
export const CARD_OUTLINE_COLOR_SELECTED = 'rgb(140,70,255)'
export const CARD_OUTLINE_COLOR_INDIRECT_HOVER = 'rgb(255, 228, 169)'
export const ACTION_DECLARATION_OUTLINE_COLOR = 'rgb(70,150,255)'

export const CARD_GLOW_COLOR = 'rgb(180,90,40)'
export const CARD_IN_PLAY_GLOW_OUTER_STRENGTH = 3
// The shape of the glow of a card ( fixed when it is created ) : Phaser samples 1 / ( quality * distance )
// radians apart up to distance pixels around each pixel. Its default ( 0.1, 10 ) is 7 rays, which
// leave the corners ragged. Cost : rays * distance samples, per glowing card
export const CARD_GLOW_QUALITY = 0.2
export const CARD_GLOW_DISTANCE = 14

export const CARD_PING_DURATION = 2000 // Total duration of the ping animation in ms
export const CARD_PING_NB_BEATS = 4 // Number of ping beats
export const CARD_PING_COLOR = 'rgb(152,32,56)'
export const CARD_PING_TINT_ALPHA = 0.15 // Peak opacity of the ping colour over the card

// Floating cost indicator ( automatic cost payment ) : the cost rises above the
// card and fades out.
export const CARD_COST_FX_DURATION = 1200 // Total duration of the rise/fade in ms
const CARD_COST_FX_TEXT_STYLE_BASE = {
    fontFamily: NUMBER_FONT_FAMILY,
    fontStyle: 'bold',
    fontSize: '24px',
    stroke: 'black',
    strokeThickness: 4,
}
export const BLOOD_COST_FX_TEXT_STYLE = { ...CARD_COST_FX_TEXT_STYLE_BASE, color: 'rgb(220,40,40)' }
export const POOL_COST_FX_TEXT_STYLE = { ...CARD_COST_FX_TEXT_STYLE_BASE, color: 'white' }

/**
 * Play Area Dimensions
 */

export const GRID_SIZE = 10 // 10 px
// How far a card lands from the one it would sit exactly on: up and to the right
export const OVERLAP_SLIDE = 2 * GRID_SIZE

export const RIGHT_COLUMN_WIDTH = 342 // column 338px + border 4px = 342px
export const WORLD_WIDTH = HD_WIDTH - RIGHT_COLUMN_WIDTH // 1578 px
export const WORLD_HEIGHT = HD_HEIGHT // 1080 px

export const PLAY_AREA_WIDTH = 64 * GRID_SIZE //640px
export const PLAY_AREA_X = (WORLD_WIDTH - PLAY_AREA_WIDTH) / 2 // 469 px
export const PLAY_AREA_Y = WORLD_HEIGHT * 0.25 + 1 // 271px

export const PLAYER_BAR_HEIGHT = 3 * GRID_SIZE // 30px
// Light player bars : the seat color, greyed ( desaturation, % )
export const PLAYER_BAR_DESATURATE = 60
// The active player's bar differs by an icon before the name, and a color at this opacity in the
// centre of its background, fading out toward both ends ( same background as the other bars there ).
// Light : its seat color, not greyed. Dark : a purple ( DARK_ACTIVE_PLAYER_GLOW_COLOR ).
export const ACTIVE_PLAYER_GRADIENT_ALPHA = 0.4
export const DARK_ACTIVE_PLAYER_GRADIENT_ALPHA = 0.25
// The color slowly breathes, to show the player is acting : from the centre, it spreads from this
// share of the bar width to the whole bar, then contracts back, over this period ( ms )
export const ACTIVE_PLAYER_GRADIENT_MIN_REACH = 0.85
export const ACTIVE_PLAYER_GRADIENT_PERIOD = 6000
// Pool - / + buttons and the votes / victory points badges of the player bar
export const POOL_BUTTON_WIDTH = 28
export const POOL_BUTTON_HEIGHT = 24
export const POOL_BUTTON_OFFSET = 40 // From the pool diamond centre
export const COUNT_BADGE_WIDTH = 30
export const COUNT_BADGE_HEIGHT = 22
// Much dimmer than the pool diamond ( 0.6 ), a grey close to the bar : the pool stays the main
// figure of the bar
export const COUNT_BADGE_FILL_ALPHA = 0.12
export const CONTROLLED_ZONE_HEIGHT = 39 * GRID_SIZE // 370px
export const TORPOR_ZONE_HEIGHT = 10 * GRID_SIZE // 100px
export const TORPOR_ZONE_Y = PLAYER_BAR_HEIGHT + CONTROLLED_ZONE_HEIGHT // 400px
export const TORPOR_ZONE_BOTTOM = TORPOR_ZONE_Y + TORPOR_ZONE_HEIGHT // 500px
export const CARD_STACKS_Y = TORPOR_ZONE_BOTTOM + GRID_SIZE // 510px
export const CARD_STACKS_HEIGHT = CARD_IN_STACK_SCALE * CARD_WIDTH + 10 // 64px
export const PLAY_AREA_HEIGHT = CARD_STACKS_Y + CARD_STACKS_HEIGHT // 574px
export const UNCONTROLLED_WIDTH = GRID_SIZE * 8 * 4 - GRID_SIZE // 310px

export const HORIZONTAL_SEPARATOR_DEFAULT_Y = TORPOR_ZONE_Y
export const HORIZONTAL_SEPARATOR_MIN_Y = PLAYER_BAR_HEIGHT + 20 * GRID_SIZE
export const HORIZONTAL_SEPARATOR_MAX_Y = TORPOR_ZONE_Y

export const VERTICAL_SEPARATOR_DEFAULT_X = PLAY_AREA_WIDTH - UNCONTROLLED_WIDTH
export const VERTICAL_SEPARATOR_MIN_X = 8 * GRID_SIZE
export const VERTICAL_SEPARATOR_MAX_X = PLAY_AREA_WIDTH - VERTICAL_SEPARATOR_MIN_X

export const HAND_HEIGHT = 205
export const HAND_WIDTH = WORLD_WIDTH * 0.99
export const HAND_X = (WORLD_WIDTH - HAND_WIDTH) / 2
export const HAND_Y = WORLD_HEIGHT - HAND_HEIGHT

export const TOP_AREA_WIDTH = PLAY_AREA_WIDTH
export const TOP_AREA_HEIGHT = WORLD_HEIGHT - PLAY_AREA_HEIGHT - HAND_HEIGHT - 10
export const TOP_AREA_X = PLAY_AREA_X

export const OTHER_PLAYERS_HORIZONTAL_GUTTER = 12
export const OTHER_PLAYERS_VERTICAL_GUTTER = 5
export const OTHER_PLAYERS_SCALE = 0.72
export const RIGHT_PLAYERS_X = WORLD_WIDTH * 0.7 + OTHER_PLAYERS_HORIZONTAL_GUTTER
export const BOTTOM_PLAYERS_Y = WORLD_HEIGHT * 0.4 + OTHER_PLAYERS_VERTICAL_GUTTER

export const TWO_PLAYERS_HORIZONTAL_GUTTER = (WORLD_WIDTH - PLAY_AREA_WIDTH * 2) / 4

/**
 * Play Area Colors
 */

export const REGION_ALPHA = OPAQUE_ALPHA * 0.83
// The play area fill is computed so that, blended over the tabletop background, the area
// around the cards keeps a luminance within this range ( cards stay readable on any background )
export const REGION_LUMINANCE_MIN = 100
export const REGION_LUMINANCE_MAX = 150
// Same, for the dark theme : dark play areas, a step lighter than the charcoal default tabletop
// ( luminance 57 )
export const DARK_REGION_LUMINANCE_MIN = 70
export const DARK_REGION_LUMINANCE_MAX = 88
export const REGION_BACKGROUND_COLOR = `rgba(128,128,128,${REGION_ALPHA / 255})`
// The card count plate is the play area color, blended this far ( 0 - 1 ) toward white
export const REGION_STACK_SIZE_LIGHTEN = 0.18
// Dark theme : the plate is the play area color itself, outlined
export const DARK_REGION_STACK_SIZE_LIGHTEN = 0
// The Edge when nobody controls it : a disc of the tabletop color, this far ( luminance )
// lighter on a dark background and darker on a light one, with a faded emblem, against the
// saturated teal disc and opaque emblem of the controlled state
export const THE_EDGE_DISC_CONTRAST = 13
export const THE_EDGE_IDLE_EMBLEM_ALPHA = 0.15
export const THE_EDGE_CONTROLLED_DISC_COLOR = 'rgb(42,92,92)' // $light-teal

// Region names are a discreet hint : the player color, opaque ( crisp edges ), blended this far
// ( 0 - 1 ) toward the mid-grey play area fill to lower its contrast
export const REGION_NAME_FADE = 0.25
// Dark theme : seat colors outside of DARK_PLAYER_COLORS are lightened by this amount
// ( HSL lightness, % ) for the player names on the dark tabletop
export const DARK_PLAYER_COLOR_LIGHTEN = 25

// Matches the CSS right-column resize handles ( $lighter-teal #3a7d7d )
export const SEPARATOR_COLOR = 'rgb(58,125,125)'
export const SEPARATOR_THICKNESS = 8

export const PLAYER_COLORS = {
    purple: 'rgb(60,20,95)', // dark purple
    green: 'rgb(15,70,35)', // dark emerald green
    crimson: 'rgb(105,20,20)', // dark crimson
    azure: 'rgb(2,75,115)', // dark azure blue
    amber: 'rgb(125,58,6)', // dark amber
}

export const ORDERED_PLAYER_COLORS = [
    PLAYER_COLORS.purple,
    PLAYER_COLORS.azure,
    PLAYER_COLORS.crimson,
    PLAYER_COLORS.green,
    PLAYER_COLORS.amber,
]

/**
 * Dark UI theme ( the light theme uses the colors defined elsewhere in this file ).
 * Neutral greys, purple only marks the current state ( active phase, selection ); keep in sync
 * with `_variables.scss`.
 */

export const DARK_ACCENT_COLOR = 'rgb(56,39,73)' // $plum
export const DARK_ACCENT_BORDER_COLOR = 'rgb(102,78,126)' // $heather
export const DARK_ACCENT_LIGHT_COLOR = 'rgb(155,128,214)' // $violet
export const DARK_CARD_OUTLINE_COLOR_SELECTED = 'rgb(204,176,232)'
// The hover / area select highlight : a muted gold rather than the light theme's bright yellow
export const DARK_HIGHLIGHT_COLOR = 'rgb(206,180,118)'
export const DARK_CARD_OUTLINE_COLOR_INDIRECT_HOVER = 'rgb(176,166,140)'
export const DARK_SURFACE_COLOR = 'rgb(30,29,32)' // $dusk-grey-3
export const DARK_SURFACE_RAISED_COLOR = 'rgb(46,45,49)' // $dusk-grey-5
// The breathing centre of the active player's bar : a muted purple ( the light accent is too pale,
// it reads as white )
export const DARK_ACTIVE_PLAYER_GLOW_COLOR = 'rgb(110,80,150)'
export const DARK_BORDER_COLOR = 'rgb(71,69,75)' // $dusk-grey-7
// Darker than the play area background : a groove rather than a frame
export const DARK_PLAY_AREA_EDGE_COLOR = 'rgb(38,37,41)'
export const DARK_REGION_NAME_COLOR = 'rgb(143,141,147)'
// Secondary texts on the play areas : votes, VP, stack sizes
export const DARK_PLAY_AREA_TEXT_COLOR = 'rgb(168,165,172)'

/**
 * Dark theme : the seat colors are stored in the game state ( shared by every client ) as the
 * light PLAYER_COLORS, and only displayed differently, as player name texts. Muted tones with
 * hues spread evenly ( no purple, to keep them apart from the accent ), and lightness offsets
 * between hue neighbours ( cyan / blue, red / gold ) so they stay apart despite the low saturation.
 */
export const DARK_PLAYER_COLORS: Record<string, string> = {
    [PLAYER_COLORS.purple]: 'rgb(103,190,199)', // cyan
    [PLAYER_COLORS.azure]: 'rgb(111,132,189)', // dusk blue
    [PLAYER_COLORS.crimson]: 'rgb(190,112,110)', // red
    [PLAYER_COLORS.green]: 'rgb(125,166,111)', // green
    [PLAYER_COLORS.amber]: 'rgb(199,180,108)', // gold
}

/**
 * Selection Area
 */

export const SELECTION_AREA_LINE_THICKNESS = 1
export const SELECTION_AREA_COLOR = HIGHLIGHT_YELLOW

/**
 * Card Group
 */

export const CARD_GROUP_OUTLINE_COLOR = 'rgb(10,165,140)'
export const CARD_GROUP_BOUNDING_BOX_THICKNESS = 1
export const CARD_GROUP_BOUNDING_BOX_COLOR = 'rgb(75,75,75)'
export const CARD_GROUP_ICON_WIDTH = 40
export const CARD_GROUP_ICON_HEIGHT = 50
export const CARD_GROUP_ICON_MARGIN = 5
export const CARD_GROUP_BACKGROUND_COLOR = 'rgba(255,255,255,0.5)'

/**
 * Counter
 */

export const COUNTER_RADIUS = 12
export const COUNTER_OUTLINE_THICKNESS = 1
export const COUNTER_HOVER_OFFSET_MULTIPLIER = 1.6
export const COUNTER_OUTLINE_COLOR = BLACK
export const COUNTER_TEXT_STYLE = {
    color: 'black',
    fontFamily: NUMBER_FONT_FAMILY,
    fontSize: '18px',
    fontStyle: 'bold',
}
export const BLOOD_COUNTER_FILL_COLOR = 'rgb(150,0,0)'
export const GREEN_COUNTER_FILL_COLOR = 'rgb(0,150,0)'
export const ORANGE_COUNTER_FILL_COLOR = 'rgb(200,150,0)'
export const PURPLE_COUNTER_FILL_COLOR = 'rgb(115,50,145)'

/**
 * Button
 */

export const BUTTON_BORDER_WIDTH = 1
export const BUTTON_BORDER_COLOR = 'rgb(26,26,26)' // $shadow-grey
export const BUTTON_BACKGROUND_COLOR = 'rgb(21,47,47)' // $shadow-teal
export const BUTTON_TEXT_STYLE = {
    color: 'white',
    fontSize: '14px',
}

// Icon size, relative to the button's smaller side
export const BUTTON_ICON_RATIO = 0.75
// Burn ( send to the ash heap ) icon : fire orange, readable on the button of both themes
export const BURN_ICON_COLOR = 'rgb(240,140,60)'
// Disconnected player icon, in the player bar. Light : a deep red, readable on the greyed seat
// color ; dark : the rose red of the HTML theme
export const DISCONNECTED_ICON_COLOR = 'rgb(125,15,30)'
export const DARK_DISCONNECTED_ICON_COLOR = 'rgb(212,103,122)' // $rose-red

export const OVERLAY_BUTTON_SIZE = COUNTER_RADIUS * COUNTER_HOVER_OFFSET_MULTIPLIER
// Gap between an overlay button sitting in a card corner and the card edges
export const OVERLAY_BUTTON_EDGE_GAP = 1.5

/**
 * Markers
 */

export const MARKERS_CARD_GAP = 15
export const MARKER_MARGIN_TOP = 5
export const MARKER_HEIGHT = 18
export const MARKER_WIDTH_PER_CHAR = 6
export const MARKER_PADDING = 8

export const MARKERS_FILL_COLOR = 'rgba(118,74,43,0.9)' // $crypt-orange
export const MARKERS_TEXT_STYLE = {
    color: 'black',
    fontSize: '10px',
}

/**
 * Wield Card Stack
 */

export const WIELD_X = 0
export const WIELD_Y = 0
export const WIELD_CARD_STACK_HEIGHT = 270
export const WIELD_ACTIONS_WIDTH = 190
export const WIELD_BORDER_COLOR = BLACK
export const WIELD_BACKGROUND_COLOR = REGION_BACKGROUND_COLOR

export const WIELD_CARD_SCALE = 0.45
export const WIELD_CARD_DISPLAY_WIDTH = WIELD_CARD_SCALE * CARD_WIDTH + 8
export const WIELD_CARDS_OFFSET = 15
// The top of the cards in the window
export const WIELD_CARD_Y = 15
export const WIELD_INDICATOR_WIDTH = 25

export const WIELD_SCROLLBAR_HEIGHT = 15
export const WIELD_SCROLLBAR_COLOR = 'rgb(60,60,60)'
export const WIELD_SCROLLBAR_ALPHA = 0.6

/**
 * Arrows
 */

export const ARROW_HEAD_WIDTH = 20
export const ARROW_HEAD_HEIGHT = 20
export const ARROW_COLOR = 'rgb(135,45,60)'

// Move To Ready ( button above a full uncontrolled vampire, and its landing preview ). Light : the
// game button green, for the button and the hints ( ripple, arrow, preview outline ). Dark : the
// UI purples. The button takes the fill of the current phase box ( $plum ), the hints take
// $violet : the darker one hardly shows as a thin line on the tabletop.
export const MOVE_TO_READY_COLOR = BUTTON_BACKGROUND_COLOR
export const DARK_MOVE_TO_READY_BUTTON_COLOR = DARK_ACCENT_COLOR
export const DARK_MOVE_TO_READY_HINT_COLOR = DARK_ACCENT_LIGHT_COLOR

/**
 * Alignment guides
 */

export const ALIGNMENT_GUIDE_THRESHOLD = 1.5 * GRID_SIZE // Distance threshold for showing alignment guide
export const ALIGNMENT_GUIDE_COLOR = 'rgb(50,200,50)'
export const ALIGNMENT_GUIDE_WIDTH = 1
export const ALIGNMENT_GUIDE_OVERSHOOT = 20

/**
 * Misc
 */

export const DRAG_DISTANCE_THRESHOLD = 5
// A finger jitters more than a mouse, so a tap needs a larger tolerance before it becomes a drag
export const TOUCH_DRAG_DISTANCE_THRESHOLD = 12
// Holding a finger still this long (ms) acts as a right click
export const LONG_PRESS_DELAY = 500
// The card of the log entry ( `LogEntry.card` ), whose name depends on the reader's vision
export const CARD_LOG_PLACEHOLDER = '[CARD]'
// The amount of a counter change ( see LogGroup ), filled with the total of its log line :
// signed ( "+3", "-2", "±0" ), or its size when the text says the way ( "Retro 2" )
export const AMOUNT_LOG_PLACEHOLDER = '[AMOUNT]'
export const COUNT_LOG_PLACEHOLDER = '[COUNT]'
// Other cards and players in a log text, referenced by oid : the client renders their name
// ( short vampire name, player color, card hover ) instead of a name frozen in the text.
// A card hidden to some players when it was logged ends with the players who could see it
// ( "[CARD:oid:player-1,player-2]", none : "[CARD:oid:]" ) : the others read "hidden card",
// even once they get to know it
export const LOG_REF_REGEX = /\[(CARD|PLAYER):([^\]:]+)(?::([^\]]*))?\]/g
export function cardLogRef(oid: string, viewers?: string[]): string {
    return viewers ? `[CARD:${oid}:${viewers.join(',')}]` : `[CARD:${oid}]`
}
export function playerLogRef(oid: string): string {
    return `[PLAYER:${oid}]`
}
// A card the log text itself reveals ( the card of a declared action ) : shown to all players,
// whatever its region. Becomes a plain card reference when logged
export const REVEALED_CARD_LOG_REF_REGEX = /\[REVEALED:([^\]]+)\]/g
export function revealedCardLogRef(oid: string): string {
    return `[REVEALED:${oid}]`
}

/**
 * Free Table
 */

export const FREE_TABLE_WIDTH = 8000
export const FREE_TABLE_HEIGHT = 6500
// Radius of the circle seats are laid out on ( see freeTableLayout.ts ). One
// value per player count rather than a single shared radius : each seating
// shape insets its edge midpoints towards the center by a different amount
// ( a square's by cos(45deg), a triangle's by cos(60deg), face-to-face not at
// all ), so a single radius put 2 players too far apart and 3 too close.
// Tuned for a roughly equal felt seat-to-center distance across counts.
export const FREE_TABLE_LAYOUT_RADIUS: Record<number, number> = {
    1: 900,
    2: 350,
    3: 1000,
    4: 800,
    5: 800,
}
// Distance from the pentagon edge to a PlayerWidget's initial anchor position
export const FREE_TABLE_PERIMETER_MARGIN = 0
// The PlayerWidget is a disc ( see PlayerWidget.vue ) : its content stacks in a
// single column with a couple of two-column rows, and it keeps its own
// orientation regardless of the seat, so a circle reads the same all around.
export const FREE_TABLE_WIDGET_RADIUS = 118
// Gap between the edge of a PlayerWidget's disc and its initial face-down crypt cards
export const FREE_TABLE_CRYPT_CARDS_MARGIN = 20
// Horizontal spacing between initial face-down crypt cards, in GRID_SIZE units
export const FREE_TABLE_CRYPT_CARDS_SPACING = 8
// Screen-space margin ( same pixel space as HAND_HEIGHT / TOP_AREA_WIDTH )
// kept clear above the seats by the default camera fit ( see
// resetFreeTableCamera ), so seats don't land flush against the top edge
export const FREE_TABLE_TOP_MARGIN = 10
export const FREE_TABLE_BOTTOM_MARGIN = 75

/** Engine **/

// The bots' settings box of an engine game, in the corner under the play area of the bottom right
// player, its bottom edge the one of the cards in hand. A full hand of seven cards, centered on the
// table, ends just short of it
export const ENGINE_SETTINGS_BOX_WIDTH = 240
export const ENGINE_SETTINGS_BOX_X = WORLD_WIDTH - ENGINE_SETTINGS_BOX_WIDTH
// The hand of an engine game stops at the box, and its cards stay centered on the table
export const ENGINE_HAND_WIDTH = ENGINE_SETTINGS_BOX_X - HAND_X - 4
export const ENGINE_HAND_CENTER_X = WORLD_WIDTH / 2 - HAND_X

export const CARD_GLOW_CANDIDATE_COLOR = ACTION_DECLARATION_OUTLINE_COLOR
export const CARD_GLOW_STAGED_COLOR = WHITE
// A card being played that a card of the hand can cancel
export const CARD_GLOW_TARGET_COLOR = 'rgb(230,60,60)'
export const CARD_IN_PLAY_GLOW_ACTOR_OUTER_STRENGTH = 1.5
// A card the engine offers : its outline is CARD_GLOW_COLOR, its glow a softer orange
export const CARD_GLOW_OFFERED_COLOR = 'rgb(215,135,80)'
export const CARD_GLOW_OFFERED_STRENGTH_FACTOR = 0.65
// A card the engine offers
export const CARD_OUTLINE_OFFERED_THICKNESS = CARD_OUTLINE_THICKNESS * 1.5

export const CHIP_RADIUS = 10
export const CHIP_GAP = 2
// The tint of a card the engine does not offer, while it offers others : it steps back. A tint
// darkens in both themes, where a transparency would lighten the card over a light table
export const ENGINE_DIMMED_TINT_COLOR = 'rgb(185,185,185)'
export const CHIP_TEXT_STYLE = {
    color: 'black',
    fontFamily: NUMBER_FONT_FAMILY,
    fontStyle: 'bold',
    fontSize: '14px',
}
export const HOSTAGE_CHIP_FILL_COLOR = 'rgb(90,160,230)'
export const NIGHTMARE_CHIP_FILL_COLOR = 'rgb(175,120,230)'
export const TORTURE_CHIP_FILL_COLOR = 'rgb(230,130,175)'
export const EFFECT_CHIP_FILL_COLOR = 'rgb(200,200,200)'
export const VANDAL_CHIP_FILL_COLOR = 'rgb(230,170,80)'
