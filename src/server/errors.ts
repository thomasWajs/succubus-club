import { englishText } from '@/shared/i18n/english.ts'
import { Message, MessageError, MessageId, MessageParams, msg } from '@/shared/i18n/message.ts'

/**
 * A refusal the server explains to the client. The player reads it in their own language
 * (the client translates the message), the logs and Sentry get the English text.
 */
export class ServerError extends MessageError {
    constructor(id: MessageId, params?: MessageParams) {
        const descriptor = msg(id, params)
        super(descriptor, englishText(descriptor))
    }
}

export class UserNotIdentified extends ServerError {
    constructor() {
        super('serverError.notIdentified')
    }
}

export class RoomNotFound extends ServerError {
    constructor(roomId: string | null) {
        super('serverError.roomNotFound', { roomId: roomId ?? '' })
    }
}

/**
 * What to tell the client about an exception. An unexpected one is a bug, whose text is
 * not meant to be translated : it goes along as is.
 */
export function errorMessageOf(error: unknown): Message {
    if (error instanceof MessageError) {
        return error.descriptor
    }
    return msg('serverError.unexpected', { detail: `${error}` })
}
