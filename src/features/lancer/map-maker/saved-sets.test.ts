import { expect, test } from 'vitest'
import {
    MAX_NAME_LENGTH,
    setObjectTypesToAdd,
    setZoneTypesToAdd,
} from './legend'
import { MAX_LEGEND_TYPES } from './map-state'
import type { ObjectType, ZoneType } from './saved-map'

const type = (name: string | undefined, color: string): ObjectType => ({
    ...(name !== undefined && { name }),
    color,
    height: 1,
    lastNumber: 1,
    footprint: 1,
})
const BLUE = type('Crates', '#137ece')
const RED = type('Crates', '#e66e6a')
const names = (types: readonly { name?: string }[]): (string | undefined)[] =>
    types.map(({ name }) => name)

test('types that match exactly are skipped, and taken names are numbered', () => {
    const wall = type('Wall', '#bbea7a')
    const { added, alreadyHere } = setObjectTypesToAdd(
        [BLUE, wall],
        [wall, RED, type('Tower', '#b4acfa')],
    )
    expect(added).toMatchObject([
        { ...RED, name: 'Crates 2' },
        { name: 'Tower', color: '#b4acfa' },
    ])
    expect(alreadyHere).toBe(1)
})

test('numbers go on past the ones that are taken, in any case', () => {
    const current = [BLUE, type('crates 2', '#bbea7a')]
    expect(names(setObjectTypesToAdd(current, [RED]).added)).toEqual([
        'Crates 3',
    ])
})

test('adding the same set again adds nothing', () => {
    const first = setObjectTypesToAdd([BLUE], [RED]).added
    const again = setObjectTypesToAdd([BLUE, ...first], [RED])
    expect(again).toMatchObject({ added: [], alreadyHere: 1 })
})

test('two in the same set that share a name both get added', () => {
    expect(names(setObjectTypesToAdd([], [BLUE, RED, RED]).added)).toEqual([
        'Crates',
        'Crates 2',
    ])
})

test('types without a name of their own never clash', () => {
    const { added } = setObjectTypesToAdd(
        [type(undefined, '#137ece')],
        [type(undefined, '#e66e6a')],
    )
    expect(names(added)).toEqual([undefined])
})

test('a long name is cut so its number fits', () => {
    const long = 'a'.repeat(MAX_NAME_LENGTH)
    const [added] = setObjectTypesToAdd(
        [type(long, '#137ece')],
        [type(long, '#e66e6a')],
    ).added
    expect(added.name).toBe(`${'a'.repeat(MAX_NAME_LENGTH - 2)} 2`)
})

test('only as many as there’s room for', () => {
    const full = Array.from({ length: MAX_LEGEND_TYPES - 1 }, (_, i) =>
        type(`Type ${i}`, '#137ece'),
    )
    expect(
        setObjectTypesToAdd(full, [RED, type('Wall', '#bbea7a')]),
    ).toMatchObject({ added: [{ name: 'Crates' }], noRoom: 1 })
})

test('zones are numbered the same way', () => {
    const fire = (color: string): ZoneType => ({
        name: 'Fire',
        color,
        stampSize: 1,
    })
    const orange = fire('#ff88001a')
    const { added, alreadyHere } = setZoneTypesToAdd(
        [orange],
        [orange, fire('#ff00001a')],
    )
    expect(names(added)).toEqual(['Fire 2'])
    expect(alreadyHere).toBe(1)
})
