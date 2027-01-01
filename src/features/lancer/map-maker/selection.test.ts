import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { mapObjects, zoneAreas } from './derive'
import { recordChanges } from './history'
import {
    DEFAULT_MAP_COLORS,
    DEFAULT_TEMPLATES,
    type GridSize,
    type MapContent,
    type TileFill,
    type UndoableMap,
} from './map-state'
import { numberByLook } from './objects'
import {
    addBox,
    findSelected,
    followStep,
    pick,
    thingsAt,
    thingsTouching,
    toggleAt,
    toSelection,
    withoutThing,
    type Selected,
    type Thing,
} from './selection'
import { customZoneKey, type ZoneKey } from './zones'

const grid: GridSize = { kind: 'square', cols: 6, rows: 6 }
const RED: TileFill = {
    color: '#e66e6a',
    height: 2,
    lastNumber: 2,
    name: 'Hab block',
}
const BLUE: TileFill = { color: '#137ece', height: 1, lastNumber: 1 }

type TestMap = UndoableMap & Parameters<typeof thingsAt>[0]

function mapWith(
    objects: [TileFill, CellId[]][],
    zones: [ZoneKey, CellId[]][] = [],
): TestMap {
    const content: MapContent = {
        grid,
        colors: DEFAULT_MAP_COLORS,
        tiles: numberByLook(
            grid,
            new Map(
                objects.flatMap(([fill, ids]) => ids.map((id) => [id, fill])),
            ),
        ),
        zones: new Map(zones.map(([zone, ids]) => [zone, new Set(ids)])),
    }
    return {
        ...DEFAULT_TEMPLATES,
        ...content,
        objects: mapObjects(content),
        areas: zoneAreas(content),
    }
}

function top(map: TestMap, id: CellId, zonesFirst = false): Thing {
    const [thing] = thingsAt(map, id, zonesFirst)
    if (!thing) throw new Error(`Nothing at ${id}`)
    return thing
}

const find = (map: TestMap, selected: Selected[]): Selected[] =>
    findSelected(map, toSelection(selected), map.tiles)
const tilesOf = (selected: readonly Selected[]): CellId[][] =>
    selected.map(({ cells }) => [...cells].sort())

describe('what a click finds', () => {
    // CZ is drawn above EZ
    const map = mapWith(
        [[RED, ['1,1', '2,1']]],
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

    const inBox = (on: TestMap, ...ids: CellId[]): string[] =>
        thingsTouching(on, new Set(ids)).map((thing) =>
            thing.layer === 'object' ? 'object' : thing.zone,
        )

    test('a box finds an object and the zone over it', () => {
        const zoned = mapWith([[RED, ['1,1', '2,1']]], [['OZ', ['1,1', '2,1']]])
        expect(inBox(zoned, '1,1', '1,2')).toEqual(['object', 'OZ'])
    })

    test('a box finds an object partly covered by several zones, and all of them', () => {
        expect(inBox(map, '1,1', '2,1').sort()).toEqual(['CZ', 'EZ', 'object'])
        // Each thing only where it is
        expect(inBox(map, '2,1')).toEqual(['object'])
        expect(inBox(map, '4,4')).toEqual(['CZ'])
        expect(inBox(map, '5,5')).toEqual([])
    })
})

describe('keeping up with the map', () => {
    test('knows a whole object from part of one', () => {
        const map = mapWith([[RED, ['1,1', '2,1']]])
        const thing = top(map, '1,1')
        expect(find(map, [pick(thing)])[0].isWhole).toBe(true)
        expect(find(map, [pick(thing, new Set(['1,1']))])[0].isWhole).toBe(
            false,
        )
    })

    test('leaves out only what’s gone or in separate pieces', () => {
        const before = mapWith([[RED, ['1,1', '2,1', '3,1', '5,5']]])
        const both = [pick(top(before, '1,1')), pick(top(before, '5,5'))]
        const split = mapWith([[RED, ['1,1', '3,1', '5,5']]])
        expect(tilesOf(find(split, both))).toEqual([['5,5']])
        expect(find(mapWith([]), both)).toEqual([])
    })

    test('a zone is only found as the same type', () => {
        const map = mapWith([], [['EZ', ['1,1']]])
        const other = mapWith([], [['CZ', ['1,1']]])
        expect(find(other, [pick(top(map, '1,1'))])).toEqual([])
    })

    test('an edited object stays the tiles it was, with its own name', () => {
        const before = mapWith([
            [BLUE, ['1,1']],
            [RED, ['2,1', '3,1']],
        ])
        const selected = { ...pick(top(before, '1,1')), isEdited: true }
        // Now it's part of the object beside it, which moving it there can do
        const after = mapWith([
            [{ ...RED, name: 'Mine' }, ['1,1']],
            [RED, ['2,1', '3,1']],
        ])
        const [found] = find(after, [selected])
        expect(tilesOf([found])).toEqual([['1,1']])
        expect(found.isWhole).toBe(true)
        expect(found.thing).toMatchObject({ object: { name: 'Mine' } })
        // Without the edit, it's one tile of the bigger object
        expect(find(after, [pick(selected.thing)])[0].isWhole).toBe(false)
    })
})

describe('Ctrl or Shift + click', () => {
    const map = mapWith(
        [
            [RED, ['1,1', '2,1', '3,1']],
            [BLUE, ['5,5']],
        ],
        [['EZ', ['1,1', '4,1']]],
    )
    const click = (selected: Selected[], id: CellId): Selected[] =>
        toggleAt(selected, thingsAt(map, id, false), id)
    const red = pick(top(map, '1,1'))

    test('adds things and takes them out, leaving the rest', () => {
        const both = click([red], '5,5')
        expect(tilesOf(both)).toEqual([['1,1', '2,1', '3,1'], ['5,5']])
        expect(tilesOf(click(both, '2,1'))).toEqual([['5,5']])
        expect(click([red], '1,1')).toEqual([])
    })

    test('a zone under a selected object is a thing of its own', () => {
        const withZone = click([red], '4,1')
        expect(withZone.map(({ thing }) => thing.layer)).toEqual([
            'object',
            'zone',
        ])
    })

    test('does nothing where there’s nothing', () => {
        expect(click([red], '0,5')).toEqual([red])
    })

    test('with only some tiles selected, picks tiles of the same thing', () => {
        const one = [pick(red.thing, new Set<CellId>(['1,1']))]
        const two = click(one, '3,1')
        expect(tilesOf(two)).toEqual([['1,1', '3,1']])
        expect(two[0].isWhole).toBe(false)
        expect(click(two, '2,1')[0].isWhole).toBe(true)
        expect(click(one, '1,1')).toEqual([])
        expect(tilesOf(click(one, '5,5'))).toEqual([['1,1'], ['5,5']])
    })
})

describe('Ctrl or Shift + drag', () => {
    const map = mapWith([
        [RED, ['1,1', '2,1', '3,1']],
        [BLUE, ['1,2', '5,5']],
    ])
    const drag = (selected: Selected[], ...ids: CellId[]): Selected[] => {
        const box = new Set(ids)
        return addBox(selected, thingsTouching(map, box), box)
    }

    test('adds what the box touches, once each', () => {
        const blue = pick(top(map, '5,5'))
        expect(tilesOf(drag([blue], '1,1', '1,2', '5,5'))).toEqual([
            ['1,1', '2,1', '3,1'],
            ['1,2'],
            ['5,5'],
        ])
    })

    test('with only some tiles selected, adds tiles and nothing around them', () => {
        const one = pick(top(map, '1,1'), new Set<CellId>(['3,1']))
        expect(tilesOf(drag([one], '1,1', '1,2'))).toEqual([['1,1', '3,1']])
    })
})

test('deleting a thing takes it, or any part of it, out of the selection', () => {
    const map = mapWith([[RED, ['1,1', '2,1']]], [['EZ', ['1,1']]])
    const red = top(map, '1,1')
    const zone = pick(top(map, '1,1', true))
    expect(
        withoutThing([pick(red, new Set<CellId>(['2,1'])), zone], red),
    ).toEqual([zone])
})

describe('undo and redo', () => {
    const fire = customZoneKey({ name: 'Fire', color: '#ff8800' })
    const smoke = customZoneKey({ name: 'Smoke', color: '#ff8800' })
    const before = mapWith([], [[fire, ['1,1', '2,1']]])
    const after = mapWith([], [[smoke, ['1,1', '2,1']]])
    const renamed = toSelection([
        { ...pick(top(after, '1,1')), isEdited: true },
    ])

    test('a renamed zone stays selected, whichever name it has', () => {
        const record = recordChanges('edit', before, after)
        if (!record) throw new Error('Nothing changed')
        const undone = followStep(renamed, record, 'undo')
        expect(findSelected(before, undone, before.tiles)).toHaveLength(1)
        const redone = followStep(undone, record, 'redo')
        expect(findSelected(after, redone, after.tiles)).toHaveLength(1)
    })

    test('undoing a change to the map’s colors leaves the selection as it is', () => {
        const colors = { background: '#ffffff', grid: '#000000' }
        const record = recordChanges('map colors', after, { ...after, colors })
        if (!record) throw new Error('Nothing changed')
        expect(followStep(renamed, record, 'undo')).toEqual(renamed)
    })

    test('undoing a change to the types leaves the selection as it is', () => {
        const record = recordChanges('object type change', after, {
            ...after,
            legend: [],
        })
        if (!record) throw new Error('Nothing changed')
        expect(followStep(renamed, record, 'undo')).toEqual(renamed)
    })

    test('anything but an edit ends the edited tiles’ own identity', () => {
        const record = recordChanges('erase', before, after)
        if (!record) throw new Error('Nothing changed')
        expect(followStep(renamed, record, 'undo')[0].isEdited).toBe(false)
    })
})
