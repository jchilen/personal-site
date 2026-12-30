import { describe, expect, test } from 'vitest'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { CellId } from '@/lib/grid/types'
import type { TileText } from './derive'
import {
    fitLabel,
    mapLabels,
    type MapLabel,
    type ShownText,
} from './map-labels'
import type { ZoneKey } from './zones'

// Every letter two thirds as wide as the text is tall, near enough to Oxanium
const measure = ({ text, size }: Pick<MapLabel, 'text' | 'size'>): number =>
    (text.length * size * 2) / 3

function tile({
    height,
    name,
    zones = [],
}: {
    height?: 2 | 10
    name?: string
    zones?: ZoneKey[]
}): TileText {
    return {
        ...(height && {
            object: {
                cells: new Set<CellId>(),
                color: '#eab308',
                height,
                name,
            },
        }),
        zones: zones.map((zone) => ({ zone, cells: new Set<CellId>() })),
    }
}

const ONLY_LABELS: ShownText = { labels: true, objectNames: false }
const ALL_TEXT: ShownText = { labels: true, objectNames: true }

const labels = (
    cell: CellId,
    text: TileText,
    grid = squareGrid(10, 10),
    shown = ONLY_LABELS,
) => mapLabels(grid, new Map([[cell, text]]), 100, measure, shown)

function expectStacked(lines: readonly MapLabel[]): void {
    for (const [i, { y, size }] of lines.entries()) {
        expect(y - size / 2).toBeGreaterThanOrEqual(200)
        expect(y + size / 2).toBeLessThanOrEqual(300)
        const below = lines[i + 1]
        if (below)
            expect(y + size / 2).toBeLessThanOrEqual(
                below.y - below.size / 2 + 1,
            )
    }
}

describe('fitLabel', () => {
    test('leaves a label alone when it fits', () => {
        expect(fitLabel({ x: 500, size: 30 }, 200, 1000, 4)).toEqual({
            x: 500,
            size: 30,
        })
    })

    test('slides it in from either edge, no farther than needed', () => {
        expect(fitLabel({ x: 50, size: 30 }, 200, 1000, 4)).toEqual({
            x: 104,
            size: 30,
        })
        expect(fitLabel({ x: 950, size: 30 }, 200, 1000, 4)).toEqual({
            x: 896,
            size: 30,
        })
    })

    test('shrinks it only when it’s wider than the map', () => {
        expect(fitLabel({ x: 50, size: 30 }, 184, 100, 4)).toEqual({
            x: 50,
            size: 15,
        })
    })
})

describe('mapLabels', () => {
    test('puts a number or a label in the middle of its tile', () => {
        expect(labels('3,2', tile({ height: 2 }))).toMatchObject([
            { kind: 'number', text: '2', x: 350, y: 250, color: '#000000' },
        ])
        expect(labels('3,2', tile({ zones: ['EZ'] }))).toMatchObject([
            { kind: 'zone', text: 'EZ', x: 350, y: 250 },
        ])
    })

    test('keeps Hard Cover on one line, inside a left-edge tile’s map', () => {
        const [label] = labels('0,0', tile({ zones: ['hardCover'] }))
        expect(label.text).toBe('HARD COVER')
        expect(label.x - measure(label) / 2).toBeCloseTo(4)
        expect(label.size).toBe(30)
    })

    test('keeps a two-digit number in a half hex from being cut off', () => {
        const grid = hexRowsEvenGrid(4, 4)
        const [label] = labels('-1,1', tile({ height: 10 }), grid)
        expect(label.x - measure(label) / 2).toBeGreaterThanOrEqual(4)
    })

    test('every number is small enough for a “10” to fit in a half hex', () => {
        // The width of the digits in the map's font, as a share of the font size
        const measureTen = ({ size }: { size: number }): number => 1.03 * size
        const [ten] = mapLabels(
            hexRowsEvenGrid(4, 4),
            new Map([['-1,1', tile({ height: 10 })]]),
            100,
            measureTen,
            ONLY_LABELS,
        )
        // Half of a 100px hex, with the usual 4px gap
        expect(ten.x - measureTen(ten) / 2).toBeGreaterThanOrEqual(4)
        expect(Math.round(ten.x + measureTen(ten) / 2)).toBeLessThanOrEqual(46)
        const [two] = labels('3,2', tile({ height: 2 }))
        expect(two.size).toBe(ten.size)
    })

    test('sharing a tile: the number above, then smaller zone labels, all inside the tile', () => {
        const zones: ZoneKey[] = ['EZ', 'DZ', 'softCover']
        const shared = labels('3,2', tile({ height: 2, zones }))
        expect(shared.map(({ text }) => text)).toEqual([
            '2',
            'EZ',
            'DZ',
            'SOFT COVER',
        ])
        expectStacked(shared)
        expect(shared[1].size).toBeLessThan(shared[0].size)
    })

    describe('object names', () => {
        const show = (text: TileText, shown = ALL_TEXT, cell: CellId = '3,2') =>
            labels(cell, text, undefined, shown)

        test('only show when they’re on, and only ones that were typed', () => {
            const texts = (text: TileText, shown?: ShownText) =>
                show(text, shown).map((label) => label.text)
            const hab = tile({ height: 2, name: 'Hab block' })
            expect(texts(hab)).toEqual(['2', 'Hab block'])
            expect(texts(hab, ONLY_LABELS)).toEqual(['2'])
            expect(texts(tile({ height: 2 }))).toEqual(['2'])
        })

        test('go centered just under the number, smaller', () => {
            const [number, name] = show(tile({ height: 2, name: 'Hab' }))
            expect(number).toMatchObject({ x: 350, y: 250 })
            expect(name).toMatchObject({ kind: 'name', x: 350 })
            expect(name.size).toBeLessThan(number.size)
            expect(name.y).toBeGreaterThan(number.y + number.size / 2)
            expect(name.y + name.size / 2).toBeLessThanOrEqual(300)
        })

        test('take the number’s place when labels are off', () => {
            const shown = { labels: false, objectNames: true }
            const hab = tile({ height: 2, name: 'Hab', zones: ['EZ'] })
            expect(show(hab, shown)).toMatchObject([
                { kind: 'name', text: 'Hab', x: 350, y: 250 },
            ])
            expect(show(tile({ height: 2, zones: ['EZ'] }), shown)).toEqual([])
        })

        test('stay between the number and any zone labels in the same tile', () => {
            const shared = show(
                tile({
                    height: 2,
                    name: 'Hab',
                    zones: ['EZ', 'DZ', 'softCover'],
                }),
            )
            expect(shared.map(({ text }) => text)).toEqual([
                '2',
                'Hab',
                'EZ',
                'DZ',
                'SOFT COVER',
            ])
            expectStacked(shared)
        })

        test('long ones keep their size past the tile, but not past the map', () => {
            const text = 'Atmospheric processor, damaged'
            const [, short] = show(tile({ height: 2, name: 'Hab' }))
            const [, long] = show(tile({ height: 2, name: text }))
            expect(long).toMatchObject({ text, size: short.size })
            expect(measure(long)).toBeGreaterThan(300)
            const [, atEdge] = show(
                tile({ height: 2, name: text }),
                ALL_TEXT,
                '0,2',
            )
            expect(atEdge.x - measure(atEdge) / 2).toBeCloseTo(4)
        })
    })
})
