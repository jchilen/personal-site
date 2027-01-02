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
        ['Frontiers: Ep. 3', 'Frontiers Ep. 3'],
        ['  Two   spaces  ', 'Two spaces'],
        ['a/b\\c<d>|e?*"', 'abcde'],
        ['../../etc', 'etc'],
        ['.hidden', 'hidden'],
        ['To be continued...', 'To be continued'],
        ['Café Łódź', 'Café Łódź'],
        ['ハブ 3 ❤️', 'ハブ 3 ❤️'],
        ['Snow \u202Egnp.exe', 'Snow gnp.exe'],
    ])('%s becomes %s', (name, expected) => {
        expect(safeFileName(name)).toBe(expected)
    })

    test.each(['', '   ', '???', '. .', '<"|">'])(
        '"%s" has nothing to use, so it becomes map',
        (name) => {
            expect(safeFileName(name)).toBe('map')
        },
    )
})

describe('file names', () => {
    const doc = newMapDoc({ kind: 'hex', cols: 50, rows: 40 })
    const named = { ...doc, name: 'Frontiers: Ep. 3' }

    test('a saved map', () => {
        expect(mapFileName(doc)).toBe('Untitled map-hex-50x40.json')
        expect(mapFileName(named)).toBe('Frontiers Ep. 3-hex-50x40.json')
    })

    test('object types and custom zones go without the map’s size', () => {
        expect(typesFileName(doc, 'object-types')).toBe(
            'Untitled map-object-types.json',
        )
        expect(typesFileName(named, 'zones')).toBe('Frontiers Ep. 3-zones.json')
    })

    test('an image gives its tile size only when it isn’t 100', () => {
        expect(imageFileName(named, 'svg', 100)).toBe(
            'Frontiers Ep. 3-hex-50x40.svg',
        )
        expect(imageFileName(named, 'png', 87)).toBe(
            'Frontiers Ep. 3-hex-50x40-87px.png',
        )
    })
})
