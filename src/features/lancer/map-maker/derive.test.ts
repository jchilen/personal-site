import { describe, expect, test } from 'vitest'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { CellId, Grid } from '@/lib/grid/types'
import {
    keepAreas,
    keepObjects,
    mapObjects,
    placeText,
    zoneAreas,
    type MapObject,
    type ZoneArea,
} from './derive'
import type { TileFill } from './map-state'
import { customZoneKey, zoneLook, type ZoneKey } from './zones'

const grid = { kind: 'square', cols: 8, rows: 8 } as const
const WALL: TileFill = { color: '#ff0000', height: 2, lastNumber: 2 }

function objectsFrom(...tiles: [CellId, TileFill][]): MapObject[] {
    return mapObjects({ grid, tiles: new Map(tiles) })
}

describe('objects', () => {
    test('are neighbors with the same color and height', () => {
        const objects = objectsFrom(
            ['0,0', WALL],
            ['1,0', WALL],
            ['2,0', { ...WALL, height: 3 }],
            ['0,1', { ...WALL, color: '#00ff00' }],
        )
        expect(objects.map(({ cells }) => [...cells])).toEqual([
            ['0,0', '1,0'],
            ['2,0'],
            ['0,1'],
        ])
    })

    test('go by the footprint most of their stamped tiles have', () => {
        const [stamped] = objectsFrom(
            ['0,0', WALL],
            ['1,0', { ...WALL, footprint: 2 }],
        )
        expect(stamped.footprint).toBe(2)
        const [drawn] = objectsFrom(['0,0', WALL])
        expect(drawn).not.toHaveProperty('footprint')
    })

    test('stay separate when they only touch at a corner', () => {
        expect(objectsFrom(['0,0', WALL], ['1,1', WALL])).toHaveLength(2)
    })

    test('merge even when their names differ', () => {
        expect(
            objectsFrom(
                ['0,0', { ...WALL, name: 'A' }],
                ['1,0', { ...WALL, name: 'B' }],
            ),
        ).toHaveLength(1)
    })
})

describe('object names', () => {
    const nameOf = (...names: (string | undefined)[]): string | undefined =>
        objectsFrom(
            ...names.map((name, i): [CellId, TileFill] => [
                `${i},0`,
                { ...WALL, ...(name && { name }) },
            ]),
        )[0].name

    test('use the most common one', () => {
        expect(nameOf('Hab', 'Wall', 'Wall')).toBe('Wall')
    })

    test('ignore unnamed tiles, even when most are', () => {
        expect(nameOf(undefined, undefined, 'Hab')).toBe('Hab')
        expect(nameOf(undefined, undefined)).toBeUndefined()
    })

    test('use the first one when they’re tied', () => {
        expect(nameOf('Wall', 'Hab')).toBe('Wall')
    })
})

describe('zone areas', () => {
    test('are neighbors of one type, listed so the topmost is last', () => {
        const fire = customZoneKey({ name: 'Fire', color: '#ff8800' })
        const zones = new Map<ZoneKey, Set<CellId>>([
            [fire, new Set(['0,0'])],
            ['EZ', new Set(['0,0', '1,0', '5,5'])],
            ['OZ', new Set(['0,0'])],
        ])
        expect(
            zoneAreas({ grid, zones }).map(({ zone, cells }) => [
                zone,
                cells.size,
            ]),
        ).toEqual([
            ['OZ', 1],
            ['EZ', 2],
            ['EZ', 1],
            [fire, 1],
        ])
    })
})

describe('where numbers and labels go', () => {
    const squares = squareGrid(8, 8)
    const hexes = hexRowsEvenGrid(8, 8)

    const object = (...cells: CellId[]): MapObject => ({
        ...WALL,
        cells: new Set(cells),
    })
    const area = (zone: ZoneKey, ...cells: CellId[]): ZoneArea => ({
        zone,
        cells: new Set(cells),
    })

    // Each tile with text in it, like { '1,0': ['2', 'EZ'] }
    function textIn(
        on: Grid,
        objects: MapObject[],
        areas: ZoneArea[],
    ): Record<string, string[]> {
        const entries = [...placeText(on, objects, areas)].map(([id, text]) => [
            id,
            [
                ...(text.object ? [String(text.object.height)] : []),
                ...text.zones.map(({ zone }) => zoneLook(zone).label),
            ],
        ])
        return Object.fromEntries(entries)
    }

    test('each in its best tile when nothing is in the way', () => {
        expect(
            textIn(
                squares,
                [object('0,0', '1,0', '2,0')],
                [area('EZ', '0,5', '1,5', '2,5')],
            ),
        ).toEqual({ '1,0': ['2'], '1,5': ['EZ'] })
    })

    test('a zone over an object of the same shape moves its label to the next-best tile', () => {
        const cells: CellId[] = ['0,0', '1,0', '2,0']
        expect(
            textIn(squares, [object(...cells)], [area('EZ', ...cells)]),
        ).toEqual({
            '1,0': ['2'],
            '0,0': ['EZ'],
        })
    })

    test('two zones of the same shape get separate tiles', () => {
        const cells: CellId[] = ['0,0', '1,0', '2,0']
        expect(
            textIn(squares, [], [area('OZ', ...cells), area('EZ', ...cells)]),
        ).toEqual({
            '1,0': ['OZ'],
            '0,0': ['EZ'],
        })
    })

    test('a label moves past every taken tile', () => {
        const cells: CellId[] = ['0,0', '1,0', '2,0']
        const areas = [area('OZ', ...cells), area('EZ', ...cells)]
        expect(textIn(squares, [object(...cells)], areas)).toEqual({
            '1,0': ['2'],
            '0,0': ['OZ'],
            '2,0': ['EZ'],
        })
    })

    test('a one-tile zone on a numbered tile shares it', () => {
        expect(textIn(squares, [object('3,3')], [area('EZ', '3,3')])).toEqual({
            '3,3': ['2', 'EZ'],
        })
    })

    test('two one-tile zones on a numbered tile all share it', () => {
        const areas = [area('OZ', '3,3'), area('EZ', '3,3')]
        expect(textIn(squares, [object('3,3')], areas)).toEqual({
            '3,3': ['2', 'OZ', 'EZ'],
        })
    })

    test('a zone shares its best tile when every one of its tiles is taken', () => {
        const objects = [
            object('0,0'),
            { ...object('1,0'), color: '#00ff00' },
            { ...object('2,0'), color: '#0000ff' },
        ]
        expect(
            textIn(squares, objects, [area('EZ', '0,0', '1,0', '2,0')]),
        ).toEqual({
            '0,0': ['2'],
            '1,0': ['2', 'EZ'],
            '2,0': ['2'],
        })
    })

    test('a one-tile zone keeps its tile, and the bigger zone around it moves', () => {
        const areas = [area('OZ', '0,0', '1,0', '2,0'), area('EZ', '1,0')]
        expect(textIn(squares, [], areas)).toEqual({
            '1,0': ['EZ'],
            '0,0': ['OZ'],
        })
    })

    test('a label shares a full hex instead of moving to a half one', () => {
        expect(
            textIn(hexes, [object('0,1')], [area('EZ', '-1,1', '0,1')]),
        ).toEqual({
            '0,1': ['2', 'EZ'],
        })
    })

    test('a zone on a lone half hex is labeled there', () => {
        expect(textIn(hexes, [], [area('EZ', '-1,1')])).toEqual({
            '-1,1': ['EZ'],
        })
    })
})

describe('things that didn’t change', () => {
    const CRATE: TileFill = { color: '#0000ff', height: 1, lastNumber: 1 }
    const before = () =>
        objectsFrom(['0,0', WALL], ['5,5', CRATE], ['6,5', CRATE])

    test('stay the same object, and the rest are new', () => {
        const keep = keepObjects()
        const [wall, crates] = keep(before())
        const next = objectsFrom(
            ['0,0', WALL],
            ['5,5', CRATE],
            ['6,5', CRATE],
            ['1,0', WALL],
        )
        const kept = keep(next)
        expect(kept).toEqual(next)
        expect(kept[0]).not.toBe(wall)
        expect(kept[1]).toBe(crates)
    })

    test.each([
        ['color', { ...WALL, color: '#00ff00' }],
        ['height', { ...WALL, height: 3 }],
        ['name', { ...WALL, name: 'Wall' }],
        ['footprint', { ...WALL, footprint: 1 }],
    ] satisfies [string, TileFill][])(
        'a new %s counts as a change',
        (_, fill) => {
            const keep = keepObjects()
            keep(before())
            const next = objectsFrom(
                ['0,0', fill],
                ['5,5', CRATE],
                ['6,5', CRATE],
            )
            expect(keep(next)).toEqual(next)
        },
    )

    test('losing a tile counts as a change', () => {
        const keep = keepObjects()
        keep(before())
        const next = objectsFrom(['0,0', WALL], ['5,5', CRATE])
        expect(keep(next)).toEqual(next)
    })

    test('a tile that moved counts as a change, with the same number of them', () => {
        const keep = keepObjects()
        keep(before())
        const next = objectsFrom(['5,5', CRATE], ['5,6', CRATE])
        expect(keep(next)).toEqual(next)
    })

    test('zones on the same tiles aren’t mixed up', () => {
        const keep = keepAreas()
        const areas = (...zones: ZoneKey[]) =>
            zoneAreas({
                grid,
                zones: new Map(
                    zones.map((zone) => [zone, new Set(['1,1'] as const)]),
                ),
            })
        const [ez] = keep(areas('EZ'))
        const kept = keep(areas('EZ', 'DZ'))
        expect(kept).toEqual(areas('EZ', 'DZ'))
        expect(kept.find(({ zone }) => zone === 'EZ')).toBe(ez)
    })
})
