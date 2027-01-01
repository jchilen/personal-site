import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { mapObjects } from './derive'
import {
    EMPTY_STATE,
    mapReducer,
    type MapAction,
    type MapState,
} from './map-reducer'
import { newMapDoc, type MapDoc, type PlacedTile } from './map-state'
import { mergeOf } from './merge-objects'
import { followStep, type Selection } from './selection'

const LOOK = { color: '#ff0000', height: 2, lastNumber: 2 } as const
const DOUBLE = { style: 'double', thickness: 'M' } as const

/** A row of one-tile objects from the left, or a gap for null */
function row(...looks: (Partial<PlacedTile> | null)[]): MapDoc {
    return {
        ...newMapDoc({ kind: 'square', cols: 8, rows: 4 }),
        tiles: new Map(
            looks.flatMap((look, i) =>
                look
                    ? [
                          [
                              `${i},0` as CellId,
                              { ...LOOK, object: i + 1, ...look },
                          ],
                      ]
                    : [],
            ),
        ),
    }
}
const differ = (...looks: Partial<PlacedTile>[]) => {
    const map = row(...looks)
    return mergeOf(map, map.tiles.keys())?.differ
}
const part = (...cells: CellId[]): Selection[number] => ({
    layer: 'object',
    cells: new Set(cells),
})
const objectsIn = ({ doc }: MapState): CellId[][] =>
    doc ? mapObjects(doc).map(({ cells }) => [...cells].sort()) : []

describe('mergeOf', () => {
    test('needs two or more objects that are all in one group', () => {
        expect(mergeOf(row({}), ['0,0'])).toBeNull()
        expect(mergeOf(row({}, null, {}), ['0,0', '2,0'])).toBeNull()
        expect(mergeOf(row({}, {}, null, {}), ['0,0', '1,0', '3,0'])).toBeNull()
        // Touching the same third one isn't enough if it isn't selected
        expect(mergeOf(row({}, {}, {}), ['0,0', '2,0'])).toBeNull()
        const all = mergeOf(row({}, {}, {}), ['0,0', '1,0', '2,0'])
        expect(all).toEqual({
            cells: new Set(['0,0', '1,0', '2,0']),
            differ: null,
        })
    })

    test('tiles that only meet at a corner don’t touch', () => {
        const map = row({})
        const tiles = new Map(map.tiles).set('1,1', { ...LOOK, object: 2 })
        expect(mergeOf({ ...map, tiles }, ['0,0', '1,1'])).toBeNull()
    })

    test('color, opacity, height, and every part of the border have to match', () => {
        for (const other of [
            { color: '#00ff00' },
            { color: '#ff000080' },
            { height: 3, lastNumber: 3 },
            { border: undefined },
            { border: { ...DOUBLE, style: 'solid' } },
            { border: { ...DOUBLE, thickness: 'L' } },
            { border: { ...DOUBLE, color: '#ffffff' } },
        ] satisfies Partial<PlacedTile>[])
            expect(
                differ({ border: DOUBLE }, { border: DOUBLE, ...other }),
            ).toBe('look')
        expect(differ({ border: DOUBLE }, { border: { ...DOUBLE } })).toBeNull()
        // The shade it has until one is picked, and the same color picked
        const picked = { ...DOUBLE, color: '#800000' }
        expect(differ({ border: DOUBLE }, { border: picked })).toBeNull()
    })

    test('so does the name, but not the footprint they were stamped with', () => {
        expect(differ({ name: 'Crate' }, { name: 'Wall' })).toBe('name')
        expect(differ({ name: 'Crate' }, {})).toBe('name')
        expect(differ({ footprint: 1 }, { footprint: 2 })).toBeNull()
        // One was drawn, and the other stamped
        expect(differ({}, { footprint: 2, stamped: true })).toBeNull()
    })
})

describe('merging', () => {
    const merge = (...parts: Selection): MapAction => ({
        type: 'merge',
        parts,
        landed: [part(...parts.flatMap(({ cells }) => [...cells]))],
    })
    const begin = (doc: MapDoc): MapState => ({ ...EMPTY_STATE, doc })

    test('makes one stamped object, which Draw stays out of, and undo splits it', () => {
        const map = row({ border: DOUBLE }, { border: DOUBLE, stamped: true })
        const merged = mapReducer(begin(map), merge(part('0,0'), part('1,0')))
        expect(objectsIn(merged)).toEqual([['0,0', '1,0']])
        const drawn = mapReducer(merged, {
            type: 'paintTiles',
            cells: ['2,0'],
            fill: LOOK,
            merges: 'drawn',
        })
        expect(objectsIn(drawn)).toEqual([['0,0', '1,0'], ['2,0']])

        expect(merged.history.past.map(({ kind }) => kind)).toEqual(['merge'])
        const undone = mapReducer(merged, { type: 'undo' })
        expect(undone.doc?.tiles).toEqual(map.tiles)
        expect(mapReducer(undone, { type: 'redo' }).doc).toEqual(merged.doc)
    })

    test('the selection follows undo and redo', () => {
        const parts = [part('0,0'), part('1,0')]
        const merged = mapReducer(begin(row({}, {})), merge(...parts))
        const [record] = merged.history.past
        const landed = [part('0,0', '1,0')]
        expect(followStep(landed, record, 'undo')).toEqual(parts)
        expect(followStep(parts, record, 'redo')).toEqual(landed)
    })

    test('ones that differ or don’t touch stay as they are', () => {
        for (const map of [
            row({}, { height: 3, lastNumber: 3 }),
            row({}, null, {}),
        ]) {
            const state = begin(map)
            const parts = [...map.tiles.keys()].map((id) => part(id))
            expect(mapReducer(state, merge(...parts))).toBe(state)
        }
    })
})
