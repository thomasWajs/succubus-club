# Coding Guidelines for Succubus Club

This document provides essential guidelines for AI agents and developers working in this repository.
It covers project structure, coding standards, and commands for linting.

---

## 1. Project Overview
Succubus Club is a TCG (Trading Card Game) web platform for playing V:TES in a browser.
Multiplayer connection can be made either directly between clients through ably (Ably mode),
or with an authoritative central server ("Succubus Club Server" ==> SCS mode).

## 2. Architecture & Data Flow

### Game State & Mutations (`src/shared/state`)
- `gameState.ts` holds the authoritative game state. NEVER mutate it directly.
- All state changes go through `GameMutation` subclasses in `gameMutations.ts`. Trigger them via the mutation trigger registry (`getMutationTrigger().act(...)` / `.actSelf(...)` from `@/shared/registries.ts`), never by writing to state fields.
- `src/shared` must stay environment-agnostic (it runs on both client and server). It reaches the outside world only through the registries in `registries.ts` (logger, game resources, game state, mutation trigger), which the client and server each register at startup.

### Client State Layer
- `src/client/state/` adapts the shared state for the browser (e.g. `applyMutationLocally` in `gameMutations.ts`, `setup.ts`).
- `src/client/store/` holds the reactive Pinia stores (`gameState.ts`, `history.ts`, `multiplayer.ts`, `core.ts`, `bus.ts`). Read reactive state from the stores, but change game state through mutations, not by writing to stores directly.

### Multiplayer (`src/client/multiplayer`)
- Two interchangeable transports implement the `Communication` interface (`communication/index.ts`):
  - `communication/ably.ts` — Ably mode: peer-to-peer between clients, with client-side `encryption.ts`.
  - `communication/scs.ts` — SCS mode: authoritative "Succubus Club Server" (`src/server`).
- `sync.ts` broadcasts/receives `GameMutation`s and keeps clients consistent (vector/Lamport clocks, resync). Gameplay code should emit mutations and let this layer handle transport, not talk to Ably/SCS directly.

### Engine Games (`src/client/engine`)
- Accepted exception: the rules engine is the authority, and `projection.ts` writes its bookkeeping (card identities, stack order, VP, ousting...) directly to the game state. Player-like actions still go through mutations. Do not "fix" it, and keep direct writes inside `src/client/engine`.

## 3. General Rules
- **Line Endings**: Always use LF line endings (never CRLF).
- **Emojis**: NEVER use emojis in the comments.

## 4. JavaScript & TypeScript
- **Semicolons**: DO NOT use semicolons at the end of statements.
- **Variables**: Prefer `const` over `let`. Avoid `var`.
- **Types**:
  - NEVER use the `any` type. Define proper interfaces or types.
  - NEVER use the non-null assertion operator `!`. Use proper null checks.
- **Naming**:
  - Use `camelCase` for TypeScript files and variable names.
  - Use `PascalCase` for classes and interfaces.
- **Imports**:
  - Use absolute paths with the `@` alias (pointing to `src/`).
  - Use `.ts` or `.vue` extensions in imports where appropriate.
  - Example: `import { Card } from '@/shared/model/Card.ts'`
- **Shared logic**: Export logic used by both client and server to `@/shared`.

## 5. Vue.js (Composition API)
- **API**: Use strictly the `<script setup>` syntax with Composition API.
- **Components**:
  - Use `PascalCase` for Vue component names (e.g., `TopBar.vue`).
  - Use self-closing tags for components without content (e.g., `<UserAvatar />`).
- **Types**: Ensure proper type definitions for props and emits.

## 6. Phaser/Vue Integration
- **GameObjects**:
  - Prefer Phavuer GameObjects components (e.g., `<Image />`, `<Rectangle />`, `<Text />`) over vanilla Phaser GameObjects.
  - Phavuer components should be used within `.vue` files in `src/client/game/objects`.

## 7. CSS / SCSS
- **Syntax**: Use Sass/SCSS syntax.
- **Reuse**: Always try to re-use existing styling by harnessing `src/client/styles/_mixins.scss`, `src/client/styles/_variables.scss`, and `src/client/styles/_base.scss`. Extract common styles into those files where needed.
- **Colors**: SCSS color variables in `_variables.scss` describe the color itself (`$shadow-grey`, `$violet`, `$dusk-grey-3`), never its use. The use is the role of a `--ui-*` token in `_theme.scss`, declared as `--ui-name: #{themed($light-color, $dark-color)}`. A new themed role is a new token there, and a new color is a new palette variable named after its look (not `$ui-something`). A color mirrored on the Phaser side (`src/shared/const/game.ts`) carries a `// $name` comment pointing to its SCSS variable.
- **Responsiveness**: DO NOT write responsive CSS. This app is desktop-only.
- **Layout**: Use CSS Grid or Flexbox. Avoid floats.
- **Organization**: Group styles by feature/component in the `src/client/styles` directory or within Vue SFCs.
- **Constraints**:
  - DO NOT use `border-radius` on buttons (no round borders).
  - Keep the pre-game screens (menus, lobby) flat: no decorative `box-shadow`. In the game, a `box-shadow` is fine when it carries a meaning (a halo that marks what the player can act on, like the glow of the cards), not as decoration.
  - Avoid `!important` declarations.

## 8. Testing
- **Test Suite**: Currently, there is no automated test suite configured in the repository.
- **Live-testing**: Do not try to start vite, SCS server, or validate in-browser rendering (playwright or such other tools).
- **Code Quality**: When changes are made, use `npm run lint:check` and `npm run format:check` to ensure correct formatting.
- **I18N**: Text a player reads is never hard-coded, see section 9. Run `npm run i18n:check` after touching a text.
- **Logs**: When touching the game log (log texts and groups of mutations, `LogEntry`, `history.ts`, the rows of `src/client/ui/ingame/rightColumn`), run `npm run log:check`. It builds the log rows of hand-written entries (`script/checkLogRows.ts`) and must pass; add a case for any new log behaviour.

## 9. Internationalization (I18N)
The interface is offered in English (the reference), French, Spanish and Brazilian Portuguese (`UI_LANGUAGES` in `src/client/i18n/languages.ts`). Languages are never mixed: every text a player reads exists in all of them.

- **Translate**: everything a player reads (labels, tooltips, `title`/`aria-label`, alerts, Phaser `<Text />`, log entries, validity reasons, server errors, prose pages). Closed sets of the game (clans, titles, disciplines, card types, sects...) go through `term()` in `@/client/i18n/terms.ts`, the game's own wording (action names, verbs) through `gameTerms.ts`.
- **Do not translate**: the English identity values the game logic reads (`Card.name`, `Card.text`, action types...: the UI shows `Card.displayName` / `Card.displayText`), what players typed (chat, player and deck names, markers), the changelog, console and Sentry messages.
- **Catalogs**: add the id to `src/shared/i18n/locales/en.json` (grouped by feature, plain text, `{name}` parameters, forms separated by `|`, a numeric `count` selects the form), then the same id, parameters and forms to `fr.json`, `es.json` and `pt-BR.json`. Translate plainly, reusing the vocabulary of the translated cards; French is the quality reference. Never concatenate sentences (word order differs): use parameters.
- **Client**: `t(id, params)` from `@/client/i18n/index.ts` (ids are typed). A link or bold word inside a sentence uses `<I18nT keypath="..." scope="global">` with a named slot, like `Contribute.vue`.
- **Shared code and server**: never write the text, build `msg(id, params)` (`@/shared/i18n/message.ts`) or throw a `MessageError`; the client translates with `translate()` / `tWithError()`.
- **Length**: other languages are longer. In a fixed space (button, label, Phaser text) use `fittedFontSize` (`@/client/i18n/fit.ts`) or wrap, and check Spanish and Portuguese.
- **Check**: `npm run i18n:check` must pass (same ids, parameters and forms as English, no unused id; `terms.*` and `botNames.*` are exempt).

---
*End of Document*
