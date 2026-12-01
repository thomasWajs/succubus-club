/**
 * Fitting a text in a fixed space. A word can be long in a language and short in another, so the
 * size follows the text itself : a text of up to `maxChars` characters keeps the base size, a
 * longer one shrinks in proportion.
 */

/** The font size, in pixels, of a text that must fit in the room of `maxChars` characters */
export function fittedFontSize(text: string, baseSize: number, maxChars: number): number {
    const length = text.length
    return length > maxChars ? Math.floor((baseSize * maxChars * 10) / length) / 10 : baseSize
}
