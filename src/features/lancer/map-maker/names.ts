// Names people type, and names in map files, which could have been made by anyone

// Control characters, line breaks, and characters nobody can see: zero-width ones, ones that flip
// the text's direction, ones that only pick a letter's style, and halves of broken emoji. They can
// disguise a name or break an SVG file
const HIDDEN = '[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}\\p{Cs}\\p{Variation_Selector}]'

// Two of them are part of how emoji are written. U+FE0F after one shows it in color, and U+200D
// between two joins them, like a family out of four people. Anywhere else they're as hidden as the rest
const EMOJI = '\\p{Extended_Pictographic}'
// The second kind is a number in a box, like 1️⃣, which starts out as a plain digit
const AFTER_EMOJI = `(?<=${EMOJI})\\ufe0f|(?<=[0-9#*])\\ufe0f(?=\\u20e3)`
// A skin tone or U+FE0F can come between an emoji and the joiner
const BETWEEN_EMOJI = `(?<=${EMOJI}[\\p{Emoji_Modifier}\\ufe0f]?)\\u200d(?=${EMOJI})`

const NOT_ALLOWED = `(?!${AFTER_EMOJI}|${BETWEEN_EMOJI})${HIDDEN}`
const HAS_HIDDEN = new RegExp(NOT_ALLOWED, 'u')
const ALL_HIDDEN = new RegExp(NOT_ALLOWED, 'gu')

export function hasHiddenCharacters(text: string): boolean {
    return HAS_HIDDEN.test(text)
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Text as the characters people see, so an accent or an emoji's parts stay together */
export function wholeCharacters(text: string): string[] {
    return Array.from(segmenter.segment(text), ({ segment }) => segment)
}

/**
 * A typed name in the form a map file accepts, so a map can never be saved with a name that stops it
 * from loading. Spaces at the ends stay, since there may be more to type
 */
export function cleanName(typed: string, maxLength: number): string {
    const visible = typed.replace(ALL_HIDDEN, '').normalize('NFC')
    let name = ''
    // By whole character, so an emoji isn't cut in half
    for (const character of wholeCharacters(visible)) {
        if (name.length + character.length > maxLength) break
        name += character
    }
    return name
}
