import { englishText } from '@/shared/i18n/english.ts'
import { Message, MessageError, MessageId, MessageParams, msg } from '@/shared/i18n/message.ts'
import { captureException, captureMessage } from './capture.ts'
import logger from './logger.ts'

/**
 * A refusal the server explains to the client. The player reads it in their own language
 * (the client translates the message), the logs and Sentry get the English text.
 *
 * `reportDetail` completes the Sentry title, and is never sent to the client. Sentry groups by
 * title : it must only hold identifiers, no player name, card or amount.
 */
export class ServerError extends MessageError {
    constructor(
        id: MessageId,
        params?: MessageParams,
        readonly reportDetail?: string,
    ) {
        const descriptor = msg(id, params)
        super(descriptor, englishText(descriptor))
    }
}

/**
 * The id of the actual reason of a refusal : some messages only wrap another one
 * ( validity.strictGame ).
 */
export function reasonId(message: Message | undefined): string {
    if (!message) {
        return 'unknown'
    }
    const reason = message.params?.reason
    return typeof reason == 'object' ? reasonId(reason) : message.id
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
 * Report a refusal : it is expected, but a client should not normally trigger one (a desync
 * between the client and the server, a race...). The title only holds identifiers, so Sentry groups
 * the refusals by cause whatever their parameters are. The English text goes to the logs.
 */
export function reportRefusal(message: Message, detail?: string) {
    const suffix = detail ? ` (${detail})` : ''
    logger.warn(`Refusal : ${englishText(message)}${suffix}`)
    captureMessage(`Server refusal : ${message.id}${suffix}`, 'warning')
}

/**
 * Report an exception caught while handling a client message : a refusal is a warning,
 * anything else is a bug.
 */
export function reportError(error: unknown) {
    if (error instanceof MessageError) {
        reportRefusal(
            error.descriptor,
            error instanceof ServerError ? error.reportDetail : undefined,
        )
    } else {
        captureException(error)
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
