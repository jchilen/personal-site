import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { mapObjects } from './derive'
import {
    newMapDoc,
    type GridKind,
    type LegendType,
    type MapDoc,
    type PlacedTile,
} from './map-state'
import { typeFromObject, type TypeFromObject } from './type-from-object'

const LOOK = {
    color: '#137ece80',
    height: 2,
    lastNumber: 2,
    border: { style: 'solid', thickness: 'M' },
} as const
const OTHER: LegendType = {
    id: 'other',
    color: '#ff0000',
    height: 1,
    lastNumber: 1,
    footprint: 1,
}

function typeOf(
    cells: readonly CellId[],
    {
        legend = [OTHER],
        kind = 'hex',
        anchor,
        ...look
    }: {
        legend?: LegendType[]
        kind?: GridKind
        anchor?: CellId
    } & Partial<Omit<PlacedTile, 'anchor'>> = {},
): TypeFromObject {
    const doc: MapDoc = {
        ...newMapDoc({ kind, cols: 50, rows: 50 }),
        legend,
        tiles: new Map(
            cells.map((id) => [
                id,
                {
                    ...LOOK,
                    ...look,
                    object: 1,
                    stamped: true,
                    ...(id === anchor && { anchor: true }),
                },
            ]),
        ),
    }
    const made = typeFromObject(doc, mapObjects(doc)[0])
    if (!made) throw new Error('Expected a type')
    return made
}
const row = (length: number): CellId[] =>
    Array.from({ length }, (_, col) => `${col},4` as const)

describe('an object as a type', () => {
    test('has its look and its shape, held by the tile with its number', () => {
        // Its name is its own
        const made = typeOf(['4,4', '5,4', '6,4'], { name: 'Bunker' })
        expect(made).toMatchObject({
            add: {
                ...LOOK,
                name: 'Custom 1',
                footprint: 'custom',
                shape: { kind: 'hex', cells: ['-1,0', '0,0', '1,0'] },
            },
        })
        expect(
            typeOf(['4,4', '5,4', '6,4'], { anchor: '6,4' }).shape.cells,
        ).toEqual(['-2,0', '-1,0', '0,0'])
    })

    test('remembers the number to go back to from ∞', () => {
        const made = typeOf(['4,4'], { height: 'infinite', lastNumber: -3 })
        expect(made).toMatchObject({
            add: { height: 'infinite', lastNumber: -3 },
        })
    })

    test('takes the first number that’s free', () => {
        const legend = ['Custom 1', 'Custom 3'].map((name) => ({
            ...OTHER,
            id: name,
            name,
        }))
        expect(typeOf(['4,4'], { legend })).toMatchObject({
            add: { name: 'Custom 2' },
        })
    })

    test('can be too large, too long, or one type too many', () => {
        const block = Array.from(
            { length: 101 },
            (_, i): CellId => `${i % 10},${Math.floor(i / 10)}`,
        )
        expect(typeOf(block)).toMatchObject({
            lockedReason: "A custom shape can't have more than 100 hexes",
        })
        expect(typeOf(block.slice(1))).toHaveProperty('add')
        expect(typeOf(row(50), { anchor: '0,4' })).toMatchObject({
            lockedReason: 'This object is too long to be an object type',
        })
        expect(typeOf(row(50))).toHaveProperty('add')
        const legend = Array.from({ length: 100 }, (_, i) => ({
            ...OTHER,
            id: `${i}`,
        }))
        expect(typeOf(['4,4'], { legend })).toMatchObject({
            lockedReason: "There can't be more than 100 object types",
        })
    })
})

describe('an object that’s like a type already', () => {
    const BENT: LegendType = {
        ...LOOK,
        id: 'bent',
        name: 'Bent',
        footprint: 'custom',
        shape: { kind: 'hex', cells: ['0,0', '1,0', '1,1'] },
    }

    test('matches at any rotation, however it’s held', () => {
        // Turned by 0°, 60°, 120°, and 180°
        const bends = [
            ['4,4', '5,4', '5,5'],
            ['4,4', '4,5', '4,6'],
            ['4,4', '3,5', '2,5'],
            ['5,5', '4,5', '4,4'],
        ] as const
        for (const bend of bends)
            expect(typeOf(bend, { legend: [OTHER, BENT] })).toHaveProperty(
                'match',
                BENT,
            )
        const straight = ['4,4', '5,4', '6,4'] as const
        expect(typeOf(straight, { legend: [BENT] })).toHaveProperty('add')
    })

    test('matches the usual footprints too, on both kinds of map', () => {
        const pair: LegendType = { ...LOOK, id: 'two', footprint: 2 }
        // Two hexes over one: the usual footprint upside down
        const flipped = ['4,5', '5,5', '5,6'] as const
        expect(typeOf(flipped, { legend: [pair] })).toHaveProperty('match')
        const square = ['4,4', '5,4', '4,5', '5,5'] as const
        expect(
            typeOf(square, { legend: [pair], kind: 'square' }),
        ).toHaveProperty('match')
    })

    test.each([
        ['color', { color: '#137ecd80' }],
        ['opacity', { color: '#137ece' }],
        ['height', { height: 3, lastNumber: 3 }],
        ['border', { border: undefined }],
        ['border style', { border: { style: 'dashed', thickness: 'M' } }],
    ] satisfies [string, Partial<LegendType>][])(
        'doesn’t match with another %s',
        (_, change) => {
            const bend = ['4,4', '5,4', '5,5'] as const
            expect(
                typeOf(bend, { legend: [{ ...BENT, ...change }] }),
            ).toHaveProperty('add')
        },
    )

    test('doesn’t match a mirror image, which no turn can make', () => {
        const hook: LegendType = {
            ...LOOK,
            id: 'hook',
            footprint: 'custom',
            shape: { kind: 'square', cells: ['0,0', '1,0', '2,0', '2,1'] },
        }
        const at = (cells: readonly CellId[]) =>
            typeOf(cells, { legend: [hook], kind: 'square' })
        expect(at(['4,4', '4,5', '4,6', '3,6'])).toHaveProperty('match')
        expect(at(['4,4', '5,4', '6,4', '4,5'])).toHaveProperty('add')
    })
})
