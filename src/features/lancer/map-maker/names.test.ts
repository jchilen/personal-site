import { expect, test } from 'vitest'
import { cleanName, hasHiddenCharacters, wholeCharacters } from './names'

const FAMILY = '👨\u200d👩\u200d👧\u200d👦'

test.each([
    ['Hab block', 'Hab block'],
    ['Café Łódź', 'Café Łódź'],
    ['Cafe\u0301', 'Café'],
    ['a\u202eb\u200bc\0d\n', 'abcd'],
    ['نقطة', 'نقطة'],
    ['Fire 🔥', 'Fire 🔥'],
    // Emoji keep what joins and colors them
    [`Crew ${FAMILY}`, `Crew ${FAMILY}`],
    ['❤\ufe0f', '❤\ufe0f'],
    ['👩🏽\u200d🚀', '👩🏽\u200d🚀'],
    ['🏳\ufe0f\u200d🌈', '🏳\ufe0f\u200d🌈'],
    ['1\ufe0f\u20e3', '1\ufe0f\u20e3'],
    // Those two characters are dropped anywhere else
    ['\u200d', ''],
    ['a\u200db', 'ab'],
    ['👩\u200d', '👩'],
    ['\u200d🚀', '🚀'],
    ['👩\u200d\u200d🚀', '👩🚀'],
    ['👩\u200da🚀', '👩a🚀'],
    ['a\ufe0f', 'a'],
    ['1\ufe0f', '1'],
    ['❤\ufe0f\ufe0f', '❤\ufe0f'],
    ['👩\u202e\u200d🚀', '👩🚀'],
    ['still typing ', 'still typing '],
])('%j becomes %j', (typed, name) => {
    expect(cleanName(typed, 30)).toBe(name)
    expect(hasHiddenCharacters(name)).toBe(false)
})

test('a long name is cut without splitting an emoji', () => {
    expect(cleanName('a'.repeat(50), 30)).toBe('a'.repeat(30))
    expect(cleanName(`${'a'.repeat(29)}🔥`, 30)).toBe('a'.repeat(29))
    // Nor a family, which would leave part of it
    expect(cleanName(`${'a'.repeat(25)}${FAMILY}`, 30)).toBe('a'.repeat(25))
    // One that normalizing makes longer
    expect(cleanName('\u0958'.repeat(30), 30)).toHaveLength(30)
})

test('a family counts as one character, so its letter spacing and drawing keep it whole', () => {
    expect(wholeCharacters(`A${FAMILY}é`)).toEqual(['A', FAMILY, 'é'])
})
