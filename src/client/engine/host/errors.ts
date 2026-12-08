import type { SpecError } from '@/client/engine/api.ts'
import { I18NMessageError, msg } from '@/shared/i18n/message.ts'

// The server unreachable, or answering with an error status
export class EngineUnreachable extends I18NMessageError {
    constructor(status?: number) {
        super(
            status === undefined ?
                msg('engine.errors.unreachable')
            :   msg('engine.errors.unreachableStatus', { status }),
            status === undefined ?
                'The engine server cannot be reached'
            :   `The engine server cannot be reached : ${status}`,
        )
    }
}

// A game the server refuses to create ( a deck it cannot play... )
export class EngineRefused extends I18NMessageError {
    constructor(
        public refusal: SpecError | null,
        text: string,
    ) {
        super(
            msg('engine.errors.refused', { text }),
            `The engine server refused the game : ${text}`,
        )
    }
}

// The game the server no longer holds ( it ended a while ago, or the server restarted )
export class EngineGone extends I18NMessageError {
    constructor() {
        super(msg('engine.errors.gone'), 'The engine server ended the game')
    }
}

// The seat joined from another tab ( a duplicated tab shares its seat ) : the game plays there now,
// never joined again from here ; a refresh takes it back
export class EngineTaken extends I18NMessageError {
    constructor() {
        super(msg('engine.errors.taken'), 'The game was opened in another tab : it plays there now')
    }
}
