import { describe, expect, test } from 'vitest'
import {
    addRecentColor,
    isHexColor,
    MAX_RECENT_COLORS,
    nextColor,
    numberColor,
    OBJECT_PALETTE,
} from './palette'

describe('numberColor', () => {
    test('is black on every palette color except the purple', () => {
        const white = OBJECT_PALETTE.filter(
            (color) => numberColor(color) === '#ffffff',
        )
        expect(white).toEqual(['#a855a7'])
    })

    test('switches where black and white have equal contrast', () => {
        // The switch is at a luminance of 0.179, between these two grays
        expect(numberColor('#757575')).toBe('#ffffff')
        expect(numberColor('#767676')).toBe('#000000')
    })
})

describe('isHexColor', () => {
    test('accepts only six-digit hex colors', () => {
        expect(isHexColor('#137ECE')).toBe(true)
        for (const value of ['#fff', 'red', '137ece', '#137ecez', 7, null]) {
            expect(isHexColor(value)).toBe(false)
        }
    })
})

describe('nextColor', () => {
    test('is a random color once the palette is used up', () => {
        const random = (value: number): string =>
            nextColor(OBJECT_PALETTE, () => value)
        // hsl(0 50% 50%) and hsl(180 70% 62.5%)
        expect(random(0)).toBe('#bf4040')
        expect(random(0.5)).toBe('#5ce2e2')
        expect(nextColor(OBJECT_PALETTE.slice(1))).toBe(OBJECT_PALETTE[0])
    })
})

test('recent colors: newest first, once each, without the palette’s own', () => {
    expect(addRecentColor(['#111111', '#222222'], '#222222')).toEqual([
        '#222222',
        '#111111',
    ])
    expect(addRecentColor(['#111111'], OBJECT_PALETTE[3])).toEqual(['#111111'])
    const full = Array.from(
        { length: MAX_RECENT_COLORS },
        (_, i) => `#00000${i}`,
    )
    expect(addRecentColor(full, '#ffffff')).toHaveLength(MAX_RECENT_COLORS)
})
