import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { mapObjects, zoneAreas } from './derive'
import type { GridSize, TileFill } from './map-state'
import { changeTiles, findSelected, select, thingsAt } from './selection'
import type { ZoneKey } from './zones'

const grid: GridSize = { kind: 'square', cols: 6, rows: 6 }
const RED: TileFill = { color: '#e66e6a', height: 2, name: 'Hab block' }

function thingsOn(
    tiles: CellId[],
    zones: [ZoneKey, CellId[]][] = [],
): Parameters<typeof thingsAt>[0] {
    return {
        objects: mapObjects({
            grid,
            tiles: new Map(tiles.map((id) => [id, RED])),
        }),
        areas: zoneAreas({
            grid,
            zones: new Map(zones.map(([zone, ids]) => [zone, new Set(ids)])),
        }),
    }
}

describe('what a click finds', () => {
    // CZ is drawn above EZ
    const map = thingsOn(
        ['1,1', '2,1'],
        [
            ['EZ', ['1,1']],
            ['CZ', ['1,1', '4,4']],
        ],
    )
    const found = (id: CellId, zonesFirst: boolean): string[] =>
        thingsAt(map, id, zonesFirst).map((thing) =>
            thing.layer === 'object' ? 'object' : thing.zone,
        )

    test('the object first, then zones from the top one down', () => {
        expect(found('1,1', false)).toEqual(['object', 'CZ', 'EZ'])
    })

    test('zones first while a zone is the brush', () => {
        expect(found('1,1', true)).toEqual(['CZ', 'EZ', 'object'])
    })

    test('whatever there is, or nothing', () => {
        expect(found('2,1', true)).toEqual(['object'])
        expect(found('4,4', false)).toEqual(['CZ'])
        expect(found('5,5', false)).toEqual([])
    })
})

describe('keeping up with the map', () => {
    test('knows a whole object from part of one', () => {
        const map = thingsOn(['1,1', '2,1'])
        const [thing] = thingsAt(map, '1,1', false)
        expect(findSelected(map, select(thing))?.isWhole).toBe(true)
        expect(
            findSelected(map, select(thing, new Set(['1,1'])))?.isWhole,
        ).toBe(false)
    })

    test('finds nothing once its tiles are gone or belong to separate pieces', () => {
        const [thing] = thingsAt(thingsOn(['1,1', '2,1', '3,1']), '1,1', false)
        const selection = select(thing)
        expect(findSelected(thingsOn(['5,5']), selection)).toBeNull()
        expect(findSelected(thingsOn(['1,1', '3,1']), selection)).toBeNull()
    })

    test('a zone is only found as the same type', () => {
        const [thing] = thingsAt(thingsOn([], [['EZ', ['1,1']]]), '1,1', false)
        const other = thingsOn([], [['CZ', ['1,1']]])
        expect(findSelected(other, select(thing))).toBeNull()
    })
})

describe('adding and removing tiles', () => {
    const map = thingsOn(['1,1', '2,1', '3,1', '5,5'])
    const [thing] = thingsAt(map, '1,1', false)
    const one = findSelected(map, select(thing, new Set(['1,1'])))
    if (!one) throw new Error('Nothing selected')

    test('adds only tiles of the same object', () => {
        const next = changeTiles(one, ['2,1', '5,5', '0,0'], 'add')
        expect(next?.cells).toEqual(new Set(['1,1', '2,1']))
    })

    test('removes tiles, down to nothing', () => {
        const whole = findSelected(map, select(thing))
        if (!whole) throw new Error('Nothing selected')
        expect(changeTiles(whole, ['2,1'], 'remove')?.cells).toEqual(
            new Set(['1,1', '3,1']),
        )
        expect(changeTiles(one, ['1,1'], 'remove')).toBeNull()
    })
})
