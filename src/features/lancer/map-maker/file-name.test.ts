import { describe, expect, test } from 'vitest'
import {
    imageFileName,
    mapFileName,
    safeFileName,
    typesFileName,
} from './file-name'
import { newMapDoc } from './map-state'

describe('safeFileName', () => {
    test.each([
        ['Frontiers: Ep. 3', 'frontiers-ep-3'],
        ['  Two   spaces  ', 'two-spaces'],
        ['Ep - 3 – Finale', 'ep-3-finale'],
        ['a/b\\c<d>|e?*"', 'abcde'],
        ['../../etc', 'etc'],
        ['--dashes--', 'dashes'],
        ['Café Łódź', 'cafe-lodz'],
        ['Cafe\u0301', 'cafe'],
        ['Smørrebrød Straße', 'smorrebrod-strasse'],
        ['ハブ 3', '3'],
        ['Snow \u202Egnp.exe', 'snow-gnpexe'],
    ])('%s becomes %s', (name, expected) => {
        expect(safeFileName(name)).toBe(expected)
    })

    test.each(['', '   ', '???', '- -', '❤️', 'ハブ', 'Карта'])(
        '"%s" has nothing to use, so it becomes map',
        (name) => {
            expect(safeFileName(name)).toBe('map')
        },
    )

    test('is at most 40 characters, and never ends in a hyphen', () => {
        expect(safeFileName('a'.repeat(60))).toBe('a'.repeat(40))
        expect(safeFileName(`${'a'.repeat(39)} bcd`)).toBe('a'.repeat(39))
    })
})

describe('file names', () => {
    const doc = newMapDoc({ kind: 'hex', cols: 50, rows: 40 })
    const named = { ...doc, name: 'Frontiers: Ep. 3' }

    test('a saved map', () => {
        expect(mapFileName(doc)).toBe('map-hex-50x40.json')
        expect(mapFileName(named)).toBe('frontiers-ep-3-hex-50x40.json')
    })

    test('object types and custom zones go without the map’s size', () => {
        expect(typesFileName(doc, 'object-types')).toBe('map-object-types.json')
        expect(typesFileName(named, 'zones')).toBe('frontiers-ep-3-zones.json')
    })

    test('an image gives its tile size only when it isn’t 100', () => {
        expect(imageFileName(named, 'svg', 100)).toBe(
            'frontiers-ep-3-hex-50x40.svg',
        )
        expect(imageFileName(named, 'png', 87)).toBe(
            'frontiers-ep-3-hex-50x40-87px.png',
        )
    })
})
