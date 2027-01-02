import { describe, expect, test } from 'vitest'
import {
    copyName,
    isUntitled,
    MAX_SAVED,
    newestFirst,
    readEntry,
    savingStatus,
    type SavedMapEntry,
} from './saved-maps'

const entry = (id: string, name: string, savedAt = 0): SavedMapEntry => ({
    id,
    name,
    savedAt,
    grid: { kind: 'hex', cols: 25, rows: 25 },
})
const WAREHOUSE = entry('w', 'Warehouse')
const FULL = Array.from({ length: MAX_SAVED }, (_, i) =>
    entry(`${i}`, `Map ${i}`),
)

describe('whether a map saves itself', () => {
    test.each(['Untitled map', 'untitled map', '  UNTITLED MAP '])(
        '"%s" never does, even if it’s in the list under another name',
        (name) => {
            expect(isUntitled(name)).toBe(true)
            expect(savingStatus({ id: 'w', name }, [WAREHOUSE])).toEqual({
                kind: 'untitled',
            })
        },
    )

    test.each(['Warehouse', 'warehouse', ' WAREHOUSE  '])(
        '"%s" doesn’t when another map is named Warehouse',
        (name) => {
            expect(savingStatus({ id: 'other', name }, [WAREHOUSE])).toEqual({
                kind: 'taken',
                name: 'Warehouse',
            })
        },
    )

    test('its own saved map doesn’t count, and a name that only starts the same isn’t taken', () => {
        const saving = { kind: 'saving' }
        expect(
            savingStatus({ id: 'w', name: 'warehouse' }, [WAREHOUSE]),
        ).toEqual(saving)
        expect(
            savingStatus({ id: 'other', name: 'Warehouse 2' }, [WAREHOUSE]),
        ).toEqual(saving)
    })

    test('with 50 saved, only the ones in the list still do', () => {
        expect(savingStatus({ id: 'new', name: 'New' }, FULL).kind).toBe('full')
        expect(
            savingStatus({ id: 'new', name: 'New' }, FULL.slice(1)).kind,
        ).toBe('saving')
        expect(savingStatus({ id: '3', name: 'Renamed' }, FULL).kind).toBe(
            'saving',
        )
        // The name is the first thing to fix
        expect(savingStatus({ id: 'new', name: 'map 3' }, FULL).kind).toBe(
            'taken',
        )
    })
})

describe('the name of a copy', () => {
    test('counts up past the ones that are taken, in any case', () => {
        const names = ['Warehouse']
        const next = (): string =>
            copyName(
                'Warehouse',
                names.map((name) => ({ name })),
            )
        expect(next()).toBe('Warehouse copy')
        names.push('warehouse COPY')
        expect(next()).toBe('Warehouse copy 2')
        names.push('Warehouse copy 2')
        expect(next()).toBe('Warehouse copy 3')
    })

    test('a long name is cut so the ending fits', () => {
        const first = copyName('a'.repeat(60), [])
        expect(first).toBe(`${'a'.repeat(55)} copy`)
        expect(copyName('a'.repeat(60), [{ name: first }])).toBe(
            `${'a'.repeat(53)} copy 2`,
        )
    })
})

test('the newest comes first', () => {
    const saved = [entry('a', 'A', 1), entry('b', 'B', 3), entry('c', 'C', 2)]
    expect(newestFirst(saved).map(({ id }) => id)).toEqual(['b', 'c', 'a'])
})

test('anything in storage that isn’t a saved map is skipped', () => {
    expect(readEntry({ ...WAREHOUSE, extra: 1 })).toEqual(WAREHOUSE)
    for (const wrong of [
        null,
        'text',
        {},
        { ...WAREHOUSE, id: 4 },
        { ...WAREHOUSE, name: undefined },
        { ...WAREHOUSE, savedAt: 'today' },
        { ...WAREHOUSE, grid: null },
        { ...WAREHOUSE, grid: { kind: 'hex', cols: 25, rows: 5000 } },
        { ...WAREHOUSE, grid: { kind: 'octagon', cols: 25, rows: 25 } },
    ])
        expect(readEntry(wrong)).toBeNull()
})
