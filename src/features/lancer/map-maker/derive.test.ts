import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import {
    keepAreas,
    keepObjects,
    mapObjects,
    zoneAreas,
    type MapObject,
} from './derive'
import type { TileFill } from './map-state'
import { numberByLook } from './objects'
import { customZoneKey, type ZoneKey } from './zones'

const grid = { kind: 'square', cols: 8, rows: 8 } as const
const WALL: TileFill = { color: '#ff0000', height: 2, lastNumber: 2 }

function objectsFrom(...tiles: [CellId, TileFill][]): MapObject[] {
    return mapObjects({ grid, tiles: numberByLook(grid, new Map(tiles)) })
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
