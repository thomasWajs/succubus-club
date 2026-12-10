import en from '@/shared/i18n/locales/en.json'
import { t } from '@/client/i18n/index.ts'
import { shuffleArray } from '@/shared/utils.ts'

/**
 * Names in the manner of the anonymous users of a shared document : an adjective and an animal,
 * from the World of Darkness. They tell nothing of the deck or the skill of the bot behind.
 *
 * The words are the ones of the catalog ( `botNames.*` ) : adding one is adding it to every
 * language. An adjective has two forms ( masculine | feminine, picked as a plural would be ) and an
 * animal says which it takes, since the name reads `Chauve-souris sombre` in French.
 */
type Adjective = keyof typeof en.botNames.adjectives
type Animal = keyof typeof en.botNames.animals

const ADJECTIVES = Object.keys(en.botNames.adjectives) as Adjective[]
const ANIMALS = Object.keys(en.botNames.animals) as Animal[]

const MASCULINE = 1
const FEMININE = 2

function botName(adjective: Adjective, animal: Animal): string {
    const feminine = t(`botNames.animals.${animal}.gender`) == 'f'
    return t(`botNames.animals.${animal}.name`, {
        adjective: t(`botNames.adjectives.${adjective}`, {
            count: feminine ? FEMININE : MASCULINE,
        }),
    })
}

/**
 * Names for `count` bots, in the language of the interface now : a game keeps the names it was
 * created with. Never twice the same adjective nor the same animal, so that they can not be
 * mistaken for each other.
 */
export function botNames(count: number): string[] {
    const adjectives = shuffleArray([...ADJECTIVES])
    const animals = shuffleArray([...ANIMALS])
    return Array.from({ length: count }, (_, i) => botName(adjectives[i], animals[i]))
}
