import type en from '@/shared/i18n/locales/en.json'

/**
 * Language-neutral messages.
 *
 * Shared code and the server never write a sentence a player reads : they build a {@link I18NMessage}
 * (an id of the catalog and its parameters), and only the client turns it into text, in the
 * language of whoever reads it. English is the reference catalog, the other languages must hold the
 * same ids.
 */

type I18NLeaves<T, Prefix extends string = ''> = {
    [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}`
    :   I18NLeaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

/** The ids of the catalog, for example `language.name` */
export type I18NMessageId = I18NLeaves<typeof en>

/** A parameter of a message : a value, or another message ( a term, a verb... ) translated in turn */
export type I18NMessageParam = string | number | I18NMessage

/**
 * The parameters of a message. A numeric `count` also selects the plural form of the message.
 */
export type I18NMessageParams = Record<string, I18NMessageParam>

export interface I18NMessage {
    id: I18NMessageId
    params?: I18NMessageParams
}

/**
 * An error whose explanation is shown to the player : it carries a {@link I18NMessage} next to its
 * English text ( for logs and Sentry ), so the client can translate it.
 */
export class I18NMessageError extends Error {
    readonly descriptor: I18NMessage

    constructor(descriptor: I18NMessage, englishText: string) {
        super(englishText)
        this.descriptor = descriptor
    }
}

export function msg(id: I18NMessageId, params?: I18NMessageParams): I18NMessage {
    return params ? { id, params } : { id }
}
