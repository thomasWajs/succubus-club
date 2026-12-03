import type en from '@/shared/i18n/locales/en.json'

/**
 * Language-neutral messages.
 *
 * Shared code and the server never write a sentence a player reads : they build a {@link Message}
 * (an id of the catalog and its parameters), and only the client turns it into text, in the
 * language of whoever reads it. English is the reference catalog, the other languages must hold the
 * same ids.
 */

type Leaves<T, Prefix extends string = ''> = {
    [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

/** The ids of the catalog, for example `language.name` */
export type MessageId = Leaves<typeof en>

/** A parameter of a message : a value, or another message ( a term, a verb... ) translated in turn */
export type MessageParam = string | number | Message

/**
 * The parameters of a message. A numeric `count` also selects the plural form of the message.
 */
export type MessageParams = Record<string, MessageParam>

export interface Message {
    id: MessageId
    params?: MessageParams
}

/**
 * An error whose explanation is shown to the player : it carries a {@link Message} next to its
 * English text ( for logs and Sentry ), so the client can translate it.
 */
export class MessageError extends Error {
    readonly descriptor: Message

    constructor(descriptor: Message, englishText: string) {
        super(englishText)
        this.descriptor = descriptor
    }
}

export function msg(id: MessageId, params?: MessageParams): Message {
    return params ? { id, params } : { id }
}
