import { describe, expect, test } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { Cell, CellId, Grid } from '@/lib/grid/types'
import { mapObjects, zoneAreas, type MapObject, type ZoneArea } from './derive'
import {
    fitLabel,
    mapLabels,
    type MapLabel,
    type ShownText,
} from './map-labels'
import type { Height } from './map-state'
import { BUILT_IN_ZONE_IDS, customZoneKey, type ZoneKey } from './zones'

// Every letter two thirds as wide as the text is tall, near enough to Oxanium
const measure = ({ text, size }: Pick<MapLabel, 'text' | 'size'>): number =>
    (text.length * size * 2) / 3

const ONLY_LABELS: ShownText = { labels: true, objectNames: false }
const ALL_TEXT: ShownText = { labels: true, objectNames: true }
const ONLY_NAMES: ShownText = { labels: false, objectNames: true }

const squares = squareGrid(10, 10)
const hexes = hexRowsEvenGrid(10, 10)

function object(
    cells: CellId[],
    { height = 2, name }: { height?: Height; name?: string } = {},
): MapObject {
    return {
        cells: new Set(cells),
        color: '#eab308',
        height,
        ...(name && { name }),
    }
}
const area = (zone: ZoneKey, ...cells: CellId[]): ZoneArea => ({
    zone,
    cells: new Set(cells),
})

/** Columns and rows of tiles, starting from one of them */
function block(from: Cell, cols: number, rows: number): CellId[] {
    return Array.from({ length: cols * rows }, (_, i) =>
        cellId({
            col: from.col + (i % cols),
            row: from.row + Math.floor(i / cols),
        }),
    )
}
const at = (col: number, row: number): Cell => ({ col, row })

const labels = (
    objects: MapObject[],
    areas: ZoneArea[],
    {
        grid = squares,
        shown = ONLY_LABELS,
    }: { grid?: Grid; shown?: ShownText } = {},
): MapLabel[] => mapLabels(grid, { objects, areas }, 100, measure, shown)

/** Whether any of the letters of two labels touch. Capitals and digits are about 0.7 as tall as the text */
function touch(a: MapLabel, b: MapLabel): boolean {
    return (
        Math.abs(a.x - b.x) < (measure(a) + measure(b)) / 2 &&
        Math.abs(a.y - b.y) < ((a.size + b.size) * 0.7) / 2
    )
}

/** Pairs where a zone label covers some other text */
function covered(all: readonly MapLabel[]): string[] {
    return all.flatMap((label, i) =>
        all
            .slice(i + 1)
            .filter(
                (other) =>
                    (label.kind === 'zone' || other.kind === 'zone') &&
                    touch(label, other),
            )
            .map((other) => `${label.text} and ${other.text}`),
    )
}

/** Each label's tile, like { EZ: '3,3' } */
function tilesOf(all: readonly MapLabel[], grid = squares) {
    return Object.fromEntries(
        all.map(({ text, x, y }) => {
            const cell = grid.cellAt(grid.toLattice({ x, y }, 100))
            return [text, cell && cellId(cell)]
        }),
    )
}

test('a stamp’s number and name go on its anchor, wherever that is', () => {
    const wall = object(block(at(1, 1), 6, 1), { name: 'Wall' })
    const [best] = labels([wall], [])
    expect(best.x).toBe(350)
    const held = { ...wall, anchor: '6,1' } as const
    for (const { x, y } of labels([held], [], { shown: ALL_TEXT })) {
        expect(x).toBe(650)
        expect(Math.round(y / 100)).toBe(2)
    }
})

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

describe('numbers and names', () => {
    test('a number or a label goes in the middle of its tile', () => {
        expect(labels([object(['3,2'])], [])).toMatchObject([
            { kind: 'number', text: '2', x: 350, y: 250, color: '#000000' },
        ])
        expect(labels([], [area('EZ', '3,2')])).toMatchObject([
            { kind: 'zone', text: 'EZ', x: 350, y: 250 },
        ])
    })

    test('a two-digit number in a half hex isn’t cut off', () => {
        const [label] = labels([object(['-1,1'], { height: 10 })], [], {
            grid: hexes,
        })
        expect(label.x - measure(label) / 2).toBeGreaterThanOrEqual(4)
    })

    test('every number is small enough for a “10” to fit in a half hex', () => {
        // The width of the digits in the map's font, as a share of the font size
        const measureTen = ({ size }: { size: number }): number => 1.03 * size
        const [ten] = mapLabels(
            hexes,
            { objects: [object(['-1,1'], { height: 10 })], areas: [] },
            100,
            measureTen,
            ONLY_LABELS,
        )
        // Half of a 100px hex, with the usual 4px gap
        expect(ten.x - measureTen(ten) / 2).toBeGreaterThanOrEqual(4)
        expect(Math.round(ten.x + measureTen(ten) / 2)).toBeLessThanOrEqual(46)
        const [two] = labels([object(['3,2'])], [])
        expect(two.size).toBe(ten.size)
    })

    test('a number too wide for a half hex gets smaller, and only there', () => {
        // How wide "−99" is in the map's font, as a share of the font size
        const measureWide = ({ size }: { size: number }): number => 1.74 * size
        const place = (id: CellId) =>
            mapLabels(
                hexes,
                { objects: [object([id], { height: -99 })], areas: [] },
                100,
                measureWide,
                ONLY_LABELS,
            )[0]
        const half = place('-1,1')
        const width = measureWide(half)
        expect(half.text).toBe('−99')
        expect(half.x - width / 2).toBeGreaterThanOrEqual(4)
        expect(half.x + width / 2).toBeLessThanOrEqual(46.01)
        expect(place('3,2').size).toBe(labels([object(['3,2'])], [])[0].size)
    })

    const show = (name?: string, shown = ALL_TEXT, id: CellId = '3,2') =>
        labels([object([id], { name })], [area('EZ', '8,8')], { shown }).filter(
            ({ kind }) => kind !== 'zone',
        )

    test('names only show when they’re on, and only ones that were typed', () => {
        const texts = (name?: string, shown?: ShownText) =>
            show(name, shown).map(({ text }) => text)
        expect(texts('Hab block')).toEqual(['2', 'Hab block'])
        expect(texts('Hab block', ONLY_LABELS)).toEqual(['2'])
        expect(texts()).toEqual(['2'])
    })

    test('a name goes centered just under the number, smaller', () => {
        const [number, name] = show('Hab')
        expect(number).toMatchObject({ x: 350, y: 250 })
        expect(name).toMatchObject({ kind: 'name', x: 350 })
        expect(name.size).toBeLessThan(number.size)
        expect(name.y).toBeGreaterThan(number.y + number.size / 2)
        expect(name.y + name.size / 2).toBeLessThanOrEqual(300)
    })

    test('a name takes the number’s place when labels are off', () => {
        const objects = [object(['3,2'], { name: 'Hab' }), object(['6,2'])]
        const areas = [area('EZ', '3,2')]
        expect(labels(objects, areas, { shown: ONLY_NAMES })).toMatchObject([
            { kind: 'name', text: 'Hab', x: 350, y: 250 },
        ])
    })

    test('long names keep their size past the tile, but not past the map', () => {
        const text = 'Atmospheric processor, damaged'
        const [, short] = show('Hab')
        const [, long] = show(text)
        expect(long).toMatchObject({ text, size: short.size })
        expect(measure(long)).toBeGreaterThan(300)
        const [, atEdge] = show(text, ALL_TEXT, '0,2')
        expect(atEdge.x - measure(atEdge) / 2).toBeCloseTo(4)
    })

    test('stay the same whatever zones are over them', () => {
        const objects = [object(['3,3'], { name: 'Cool name' })]
        const alone = labels(objects, [], { shown: ALL_TEXT })
        const areas = BUILT_IN_ZONE_IDS.map((zone) => area(zone, '3,3'))
        expect(labels(objects, areas, { shown: ALL_TEXT })).toEqual(
            expect.arrayContaining(alone),
        )
    })
})

describe('zone labels', () => {
    const ROW: CellId[] = ['3,5', '4,5', '5,5']

    test('stay on one line at full size, slid in from the edge of the map', () => {
        const [label] = labels([], [area('hardCover', '0,0')])
        expect(label.text).toBe('HARD COVER')
        expect(label.x - measure(label) / 2).toBeCloseTo(4)
        expect(label.size).toBe(30)
    })

    test('move to the nearest tile with room', () => {
        const areas = [area('OZ', ...ROW), area('EZ', ...ROW)]
        expect(tilesOf(labels([object(ROW)], areas))).toEqual({
            2: '4,5',
            OZ: '3,5',
            EZ: '5,5',
        })
    })

    test('a one-tile zone keeps its tile, and the bigger zone around it moves', () => {
        const areas = [area('OZ', ...ROW), area('EZ', '4,5')]
        expect(tilesOf(labels([], areas))).toEqual({ EZ: '4,5', OZ: '3,5' })
    })

    test('stay in a full hex instead of moving to a half one', () => {
        const all = labels([object(['0,1'])], [area('EZ', '-1,1', '0,1')], {
            grid: hexes,
        })
        expect(tilesOf(all, hexes)).toEqual({ 2: '0,1', EZ: '0,1' })
        expect(covered(all)).toEqual([])
        const alone = labels([], [area('EZ', '-1,1')], { grid: hexes })
        expect(tilesOf(alone, hexes)).toEqual({ EZ: '-1,1' })
    })

    // Soft Cover used to go over the number, or over another zone's label
    test.each([
        ['all of it', block(at(3, 3), 3, 3)],
        ['its middle row', block(at(3, 4), 3, 1)],
        ['its middle tile', block(at(4, 4), 1, 1)],
        ['more than all of it', block(at(2, 2), 5, 5)],
    ])('five zones on a named object, and Soft Cover on %s', (_, cover) => {
        const cells = block(at(3, 3), 3, 3)
        const objects = [object(cells, { height: 3, name: 'Cool name' })]
        const zones: ZoneKey[] = ['DZ', 'OZ', 'IZ', 'EZ', 'CZ']
        const areas = [
            ...zones.map((zone) => area(zone, ...cells)),
            area('softCover', ...cover),
        ]
        const all = labels(objects, areas, { shown: ALL_TEXT })
        expect(all).toHaveLength(8)
        expect(all[0]).toMatchObject({ text: '3', x: 450, y: 450 })
        expect(covered(all)).toEqual([])
    })

    test('a one-tile object under one zone with a long name', () => {
        const zone = customZoneKey({
            name: 'Collapsing reactor, no entry',
            color: '#ff8800',
        })
        for (const grid of [squares, hexes]) {
            const all = labels(
                [object(['5,5'], { name: 'Reactor' })],
                [area(zone, '5,5')],
                { grid, shown: ALL_TEXT },
            )
            expect(all).toHaveLength(3)
            expect(covered(all)).toEqual([])
            // It's longer than the tile, and still full size
            expect(all[2].size).toBe(30)
            expect(tilesOf(all, grid)).toMatchObject({ [all[2].text]: '5,5' })
        }
    })

    test('get smaller when that’s what makes room, but never under 70%', () => {
        const cells = block(at(3, 3), 3, 3)
        const zones: ZoneKey[] = ['DZ', 'OZ', 'IZ', 'EZ', 'softCover']
        const all = labels(
            [object(cells)],
            zones.map((zone) => area(zone, ...cells)),
        )
        const sizes = Object.fromEntries(all.map((l) => [l.text, l.size]))
        expect(sizes['DZ']).toBe(30)
        expect(sizes['SOFT COVER']).toBeLessThan(30)
        expect(sizes['SOFT COVER']).toBeGreaterThanOrEqual(21)
        expect(covered(all)).toEqual([])
    })

    test('cover each other when a tile has too many, but never the number or the name', () => {
        const all = labels(
            [object(['5,5'], { name: 'Hab' })],
            BUILT_IN_ZONE_IDS.map((zone) => area(zone, '5,5')),
            { shown: ALL_TEXT },
        )
        expect(all).toHaveLength(2 + BUILT_IN_ZONE_IDS.length)
        const pairs = covered(all)
        expect(pairs).not.toEqual([])
        expect(pairs.filter((pair) => /^(2|Hab) and/.test(pair))).toEqual([])
    })

    test('never cover a number or a name, on the most crowded map', () => {
        for (const kind of ['square', 'hex'] as const) {
            const grid = kind === 'hex' ? hexes : squares
            const tiles = new Map(
                grid.cells.map((cell, i) => [
                    cellId(cell),
                    {
                        color: '#e66e6a',
                        height: ((i % 7) + 10) as Height,
                        lastNumber: 1 as const,
                        name: 'Atmospheric processor',
                        object: i + 1,
                    },
                ]),
            )
            const size = { kind, cols: 10, rows: 10 }
            const objects = mapObjects({ grid: size, tiles })
            const patches = grid.cells
                .filter(({ col, row }) => (col + row) % 3 > 0)
                .map(cellId)
            const areas = zoneAreas({
                grid: size,
                zones: new Map(
                    BUILT_IN_ZONE_IDS.map((zone) => [zone, new Set(patches)]),
                ),
            })
            const all = labels(objects, areas, { grid, shown: ALL_TEXT })
            const zoneLabels = all.filter((label) => label.kind === 'zone')
            // Every zone has its label
            expect(zoneLabels).toHaveLength(areas.length)
            const others = all.filter((label) => label.kind !== 'zone')
            expect(
                zoneLabels.filter((label) =>
                    others.some((other) => touch(label, other)),
                ),
            ).toEqual([])
            for (const { y, size } of zoneLabels) {
                expect(y - size / 2).toBeGreaterThanOrEqual(0)
                expect(y + size / 2).toBeLessThanOrEqual(
                    grid.pixelSize(100).height,
                )
            }
        }
    })

    test('don’t move while something is painted elsewhere, or when the painting order differs', () => {
        const cells = block(at(1, 1), 3, 3)
        const things = {
            objects: [object(cells)],
            areas: BUILT_IN_ZONE_IDS.map((zone) => area(zone, ...cells)),
        }
        const before = labels(things.objects, things.areas)
        const after = labels(
            [...things.objects, object(['8,8'], { height: 1 })],
            [...things.areas, area('EZ', '7,7', '8,7')],
        )
        expect(after).toEqual(expect.arrayContaining(before))
        const byKey = (all: MapLabel[]) =>
            all.toSorted((a, b) => (a.key < b.key ? -1 : 1))
        expect(
            byKey(labels(things.objects, things.areas.toReversed())),
        ).toEqual(byKey(before))
    })
})

test('a number stays readable under a solid zone, which only counts on its own tile', () => {
    const smoke = customZoneKey({ name: 'Smoke', color: '#000000' })
    const numberIn = (...zoneCells: CellId[]): string | undefined =>
        mapLabels(
            squares,
            {
                objects: [object(['1,1', '2,1'])],
                areas: [area(smoke, ...zoneCells)],
            },
            100,
            measure,
            ONLY_LABELS,
        ).find(({ kind }) => kind === 'number')?.color
    const [first, second] = ['1,1', '2,1'] as const
    const colors = [numberIn(first), numberIn(second)]
    expect(colors.sort()).toEqual(['#000000', '#ffffff'])
    expect(numberIn(first, second)).toBe('#ffffff')
})
