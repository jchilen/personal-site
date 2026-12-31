import { describe, expect, test } from 'vitest'
import {
    addRecentColor,
    cleanColor,
    isHexColor,
    MAX_RECENT_COLORS,
    nextColor,
    lineColor,
    numberColor,
    OBJECT_PALETTE,
    opacityOf,
    recolor,
    withOpacity,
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

    test('goes by what shows over the black map', () => {
        expect(numberColor('#ffffff')).toBe('#000000')
        expect(numberColor('#ffffff33')).toBe('#ffffff')
        expect(numberColor('#ffffff00')).toBe('#ffffff')
    })

    test('stays readable under a solid zone, and a faint one never changes it', () => {
        expect(numberColor('#ffffff', ['#000000'])).toBe('#ffffff')
        expect(numberColor('#137ece1a', ['#ffffff'])).toBe('#000000')
        // The top one counts
        expect(numberColor('#ffffff', ['#000000', '#ffffff'])).toBe('#000000')
        for (const color of OBJECT_PALETTE) {
            const alone = numberColor(color)
            for (const zone of ['#ffffff1a', '#0000001a', '#64f3d71a'])
                expect(numberColor(color, [zone])).toBe(alone)
        }
    })
})

describe('isHexColor', () => {
    test('accepts only hex colors with six digits, or eight with an opacity', () => {
        expect(isHexColor('#137ECE')).toBe(true)
        expect(isHexColor('#137ECE80')).toBe(true)
        for (const value of [
            '#fff',
            'red',
            '137ece',
            '#137ecez',
            '#137ece8',
            7,
            null,
        ]) {
            expect(isHexColor(value)).toBe(false)
        }
    })
})

describe('opacity', () => {
    test('every whole percent is written one way, and reads back the same', () => {
        const all = Array.from({ length: 101 }, (_, percent) => {
            const color = withOpacity('#137ece', percent / 100)
            expect(opacityOf(color)).toBe(percent / 100)
            expect(cleanColor(color)).toBe(color)
            return color
        })
        expect(new Set(all).size).toBe(101)
        expect(all[100]).toBe('#137ece')
        expect(all[50]).toBe('#137ece80')
        expect(all[0]).toBe('#137ece00')
    })

    test('cleaning gives the nearest percent, in lowercase', () => {
        expect(cleanColor('#137ECEFF')).toBe('#137ece')
        expect(cleanColor('#137ECE81')).toBe(withOpacity('#137ece', 0.51))
    })

    test('recoloring changes only what was picked', () => {
        expect(recolor('#137ece80', { color: '#FF0000' })).toBe('#ff000080')
        expect(recolor('#137ece80', { opacity: 1 })).toBe('#137ece')
        expect(recolor('#137ece', { color: '#ff0000', opacity: 0 })).toBe(
            '#ff000000',
        )
        expect(recolor('#137ece80', {})).toBe('#137ece80')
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

describe('on a map with its own background', () => {
    test('a number on a see-through object goes by what shows through it', () => {
        expect(numberColor('#137ece1a')).toBe('#ffffff')
        expect(numberColor('#137ece1a', [], '#ffffff')).toBe('#000000')
        // A solid one covers it
        expect(numberColor('#000000', [], '#ffffff')).toBe('#ffffff')
        // Nobody knows what's behind a see-through background, so it counts as black
        expect(numberColor('#137ece1a', [], '#ffffffe6')).toBe('#ffffff')
    })

    test('lines are black on a light background, and white on a dark or see-through one', () => {
        expect(lineColor('#000000')).toBe('#ffffff')
        // The same two grays numbers change at
        expect(lineColor('#757575')).toBe('#ffffff')
        expect(lineColor('#767676')).toBe('#000000')
        expect(lineColor('#ffffff')).toBe('#000000')
        expect(lineColor('#fffffffc')).toBe('#ffffff')
    })
})
