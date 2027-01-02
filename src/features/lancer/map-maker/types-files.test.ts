import { describe, expect, test } from 'vitest'
import { objectTypesToAdd, zoneTypesToAdd } from './legend'
import { EMPTY_STATE, mapReducer } from './map-reducer'
import {
    DEFAULT_LEGEND,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    newMapDoc,
    type CustomZoneType,
    type LegendType,
} from './map-state'
import { addedTypesText, loadProblem } from './map-text'
import {
    parseFile,
    toSaved,
    toSavedCustomZones,
    toSavedObjectTypes,
    TYPES_VERSION,
    type LoadedFile,
} from './saved-map'

const HAB: LegendType = {
    id: 'hab',
    color: '#e66e6a80',
    height: 'infinite',
    lastNumber: -3,
    name: 'Hab block',
    footprint: 2,
    border: { style: 'double', thickness: 'L', color: '#ffffff80' },
}
const WALL: LegendType = {
    id: 'wall',
    color: '#137ece',
    height: 2,
    lastNumber: 2,
    footprint: 'custom',
    shape: { kind: 'hex', cells: ['0,0', '1,0', '0,1'] },
}
const FIRE: CustomZoneType = {
    id: 'fire',
    name: 'Fire',
    color: '#ff880033',
    stampSize: 3,
}
const DOC = {
    ...newMapDoc({ kind: 'hex', cols: 6, rows: 5 }),
    legend: [...DEFAULT_LEGEND, HAB, WALL],
    customZoneTypes: [FIRE],
}

const withoutId = <T extends { id: string }>(type: T): Omit<T, 'id'> => {
    const copy: Partial<T> & Omit<T, 'id'> = { ...type }
    delete copy.id
    return copy
}
const zones = (count: number, name = 'Zone'): CustomZoneType[] =>
    Array.from({ length: count }, (_, i) => ({
        ...FIRE,
        id: `${name}-${i}`,
        name: `${name} ${i}`,
    }))

describe('files with only object types or custom zones', () => {
    test('object types come back with every setting', () => {
        const text = JSON.stringify(toSavedObjectTypes(DOC))
        expect(parseFile(text)).toEqual({
            kind: 'objectTypes',
            types: DOC.legend.map(withoutId),
        })
        expect(text).not.toContain('Fire')
    })

    test('a file from when types could be flipped loads without it', () => {
        const types = DOC.legend.map(withoutId)
        const text = JSON.stringify({
            kind: 'object-types',
            version: 1,
            types: types.map((type, i) => ({ ...type, flipped: i % 2 === 0 })),
        })
        expect(parseFile(text)).toEqual({ kind: 'objectTypes', types })
    })

    test('a file from before borders loads, with none', () => {
        const { border, ...plain } = withoutId(HAB)
        expect(border).toBeDefined()
        const text = JSON.stringify({
            kind: 'object-types',
            version: 2,
            types: [plain],
        })
        expect(parseFile(text)).toEqual({
            kind: 'objectTypes',
            types: [plain],
        })
    })

    test('a file from before custom footprints loads', () => {
        const types = [...DEFAULT_LEGEND, HAB].map(withoutId)
        const text = JSON.stringify({ kind: 'object-types', version: 3, types })
        expect(parseFile(text)).toEqual({ kind: 'objectTypes', types })
    })

    test('custom zones come back with every setting, and no built-in ones', () => {
        const text = JSON.stringify(toSavedCustomZones(DOC))
        expect(parseFile(text)).toEqual({
            kind: 'customZones',
            types: [withoutId(FIRE)],
        })
        expect(text).not.toContain('Hab block')
    })

    test('a newer one says what it is, whatever else is in it', () => {
        expect(
            parseFile(
                JSON.stringify({
                    kind: 'custom-zones',
                    version: TYPES_VERSION + 1,
                    types: 'new',
                }),
            ),
        ).toEqual({ kind: 'newerVersion', of: 'customZones' })
    })

    test('a whole map is still a map', () => {
        expect(parseFile(JSON.stringify(toSaved(DOC)))).toEqual({
            kind: 'map',
            doc: DOC,
        })
    })
})

describe('adding loaded types', () => {
    test('skips the ones already here, and gives the rest their own IDs', () => {
        const sturdy = { ...HAB, height: 4, lastNumber: 4 }
        // A map's own types, with the same IDs as these
        const { added, alreadyHere, noRoom } = objectTypesToAdd(DOC.legend, [
            ...DOC.legend,
            sturdy,
        ])
        expect(added).toEqual([{ ...sturdy, id: expect.any(String) }])
        expect(added[0].id).not.toBe(HAB.id)
        expect([alreadyHere, noRoom]).toEqual([6, 0])
    })

    test('any setting that shows makes it a different type', () => {
        for (const change of [
            { name: 'Hab' },
            { name: undefined },
            { color: '#e66e6a' },
            { height: 2, lastNumber: 2 },
            { footprint: 3 },
            { border: undefined },
            { border: { style: 'solid', thickness: 'L', color: '#ffffff80' } },
            { border: { style: 'double', thickness: 'S', color: '#ffffff80' } },
            { border: { style: 'double', thickness: 'L' } },
        ] satisfies Partial<LegendType>[])
            expect(
                objectTypesToAdd([HAB], [{ ...HAB, ...change }]).added,
            ).toHaveLength(1)
        const square = { kind: 'square', cells: ['0,0', '1,0'] } as const
        const shorter = { kind: 'hex', cells: ['0,0', '1,0'] } as const
        for (const change of [
            { footprint: 1 },
            { rotation: 60 },
            { shape: square },
            { shape: shorter },
        ] satisfies Partial<LegendType>[])
            expect(
                objectTypesToAdd([WALL], [{ ...WALL, ...change }]).added,
            ).toHaveLength(1)
        // This one can't be seen
        const other = { ...HAB, lastNumber: 5 }
        expect(objectTypesToAdd([HAB], [other]).added).toEqual([])
    })

    test('a zone is the same one if its name and color are', () => {
        const { added, alreadyHere } = zoneTypesToAdd(
            [FIRE],
            [
                { ...FIRE, stampSize: 1 },
                { ...FIRE, color: '#ff8800' },
                { ...FIRE, name: 'Smoke' },
                { ...FIRE, name: 'Smoke' },
            ],
        )
        expect(added.map(({ name, color }) => [name, color])).toEqual([
            ['Fire', '#ff8800'],
            ['Smoke', FIRE.color],
        ])
        expect(alreadyHere).toBe(2)
    })

    test('past the limit, what fits is added and the rest is counted', () => {
        const current = zones(MAX_CUSTOM_ZONE_TYPES - 2)
        const loaded = [...current.slice(0, 3), ...zones(5, 'New')]
        const result = zoneTypesToAdd(current, loaded)
        expect(result.added.map(({ name }) => name)).toEqual(['New 0', 'New 1'])
        expect([result.alreadyHere, result.noRoom]).toEqual([3, 3])

        const legend = Array.from({ length: MAX_LEGEND_TYPES }, (_, i) => ({
            ...HAB,
            name: `Hab ${i}`,
        }))
        expect(objectTypesToAdd(legend, [HAB])).toEqual({
            added: [],
            alreadyHere: 0,
            noRoom: 1,
        })
    })

    test('the map gets them after its own, and never more than the most', () => {
        const state = { ...EMPTY_STATE, doc: DOC }
        const more = mapReducer(state, {
            type: 'addCustomZoneTypes',
            types: zones(MAX_CUSTOM_ZONE_TYPES),
        }).doc?.customZoneTypes
        expect(more?.[0]).toBe(FIRE)
        expect(more).toHaveLength(MAX_CUSTOM_ZONE_TYPES)
        const legend = mapReducer(state, {
            type: 'addLegendTypes',
            types: [{ ...HAB, id: 'new' }],
        }).doc?.legend
        expect(legend?.map(({ id }) => id).slice(-2)).toEqual(['wall', 'new'])
    })
})

describe('what loading types says', () => {
    test.each([
        [3, 2, 0, 'Added 3 object types. 2 were already here.'],
        [1, 0, 0, 'Added 1 object type.'],
        [0, 1, 0, 'No new object types. 1 was already here.'],
        [0, 0, 0, 'That file has no object types.'],
        [
            2,
            1,
            4,
            "Added 2 object types. 1 was already here. 4 were skipped, since there can't be more than 100 object types.",
        ],
        [
            0,
            0,
            1,
            "1 was skipped, since there can't be more than 100 object types.",
        ],
    ])(
        '%i added, %i already here, %i past the limit',
        (...[added, alreadyHere, noRoom, text]) => {
            const types = { added: Array(added).fill(HAB), alreadyHere, noRoom }
            expect(addedTypesText('objectTypes', types)).toBe(text)
        },
    )

    test('a file for something else says what it is and where it goes', () => {
        const objects: LoadedFile = { kind: 'objectTypes', types: [] }
        const custom: LoadedFile = { kind: 'customZones', types: [] }
        const only =
            'That file only has object types. Upload them with the icon next to Objects.'
        expect(loadProblem(objects, 'map', true)).toBe(only)
        expect(loadProblem(objects, 'customZones', true)).toBe(only)
        expect(
            loadProblem(
                { kind: 'newerVersion', of: 'objectTypes' },
                'map',
                true,
            ),
        ).toBe(only)
        expect(loadProblem(custom, 'map', false)).toBe(
            'That file only has custom zones. Make a map first, then upload them with the icon next to Zones.',
        )
    })
})
