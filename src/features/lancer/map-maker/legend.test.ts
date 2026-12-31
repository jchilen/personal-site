import { describe, expect, test } from 'vitest'
import {
    editHeight,
    newCustomZoneType,
    newLegendType,
    parseHeight,
    type Heights,
} from './legend'
import { DEFAULT_LEGEND, type NumberedHeight } from './map-state'
import { titleOf } from './map-text'
import { OBJECT_PALETTE, opacityOf } from './palette'

describe('changing a height', () => {
    const up = { by: 1 } as const
    const down = { by: -1 } as const

    const from = (height: NumberedHeight): Heights => ({
        height,
        lastNumber: height,
    })

    test('steps through ½ and the numbers, and stops at both ends', () => {
        expect(editHeight(from('half'), up)).toEqual(from(1))
        expect(editHeight(from(10), up)).toEqual(from(11))
        expect(editHeight(from(98), up)).toEqual(from(99))
        expect(editHeight(from(99), up)).toEqual(from(99))
        expect(editHeight(from(2), down)).toEqual(from(1))
        expect(editHeight(from(1), down)).toEqual(from('half'))
        expect(editHeight(from(-98), down)).toEqual(from(-99))
        expect(editHeight(from(-99), down)).toEqual(from(-99))
    })

    test('steps past 0 in both directions, which isn’t a height', () => {
        const order: NumberedHeight[] = [2, 1, 'half', 'negativeHalf', -1, -2]
        for (const [i, height] of order.slice(1).entries()) {
            expect(editHeight(from(order[i]), down)).toEqual(from(height))
            expect(editHeight(from(height), up)).toEqual(from(order[i]))
        }
    })

    test('∞ keeps the number it came from, and − goes back to it', () => {
        const infinite = editHeight(from(7), { to: 'infinite' })
        expect(infinite).toEqual({ height: 'infinite', lastNumber: 7 })
        expect(editHeight(infinite, up)).toEqual(infinite)
        expect(editHeight(infinite, { to: 'infinite' })).toEqual(infinite)
        expect(editHeight(infinite, down)).toEqual(from(7))
        expect(editHeight(infinite, { to: 12 })).toEqual(from(12))
    })

    test('new types start at 1, so ∞ goes back to that', () => {
        const infinite = editHeight(newLegendType([]), { to: 'infinite' })
        expect(editHeight(infinite, down).height).toBe(1)
    })
})

describe('typed heights', () => {
    test.each(['½', '0.5', '.5', ' .5 '])('%j is ½', (text) => {
        expect(parseHeight(text)).toBe('half')
    })

    test.each(['-½', '−½', '-0.5', '−.5'])('%j is −½', (text) => {
        expect(parseHeight(text)).toBe('negativeHalf')
    })

    test('either minus sign works, down to −99', () => {
        expect(['-2', '−2', '-99', ' −1 '].map(parseHeight)).toEqual([
            -2, -2, -99, -1,
        ])
    })

    test('whole numbers from 1 to 99 work', () => {
        expect(['1', '42', '99', ' 7 '].map(parseHeight)).toEqual([
            1, 42, 99, 7,
        ])
    })

    test.each([
        '',
        ' ',
        '0',
        '-0',
        '100',
        '-100',
        '--2',
        '-',
        '-1.5',
        '1.5',
        '2–3',
        '∞',
        '1e1',
        'tall',
    ])('%j isn’t a height', (text) => {
        expect(parseHeight(text)).toBeNull()
    })
})

describe('new types', () => {
    test('legend types take the palette in order, then a random color', () => {
        const legend = [...DEFAULT_LEGEND]
        while (legend.length < 11) legend.push(newLegendType(legend))
        const colors = legend.map(({ color }) => color)
        expect(colors.slice(0, 10)).toEqual([...OBJECT_PALETTE])
        expect(OBJECT_PALETTE).not.toContain(colors[10])
        expect(titleOf(legend[4])).toBe('Size 1')
    })

    test('a color that was given up is used again first', () => {
        const legend = DEFAULT_LEGEND.filter((_, i) => i !== 1)
        expect(newLegendType(legend).color).toBe(OBJECT_PALETTE[1])
    })

    test('custom zones never start out the same as another', () => {
        const first = newCustomZoneType([])
        // As faint as the zones that are always there
        expect(opacityOf(first.color)).toBe(0.1)
        const second = newCustomZoneType([first])
        expect([first.name, second.name]).toEqual(['Custom', 'Custom'])
        expect(second.color).not.toBe(first.color)
    })
})
