import { expect, test } from 'vitest'
import { mapLineStyle } from './map-lines'

test.each([
    ['black', '#000000', '#ffffff'],
    ['white', '#ffffff', '#000000'],
    // The two grays that numbers change at
    ['a dark gray', '#757575', '#ffffff'],
    ['a light gray', '#767676', '#000000'],
    // As they look over black
    ['90% white', '#ffffffe6', '#000000'],
    ['20% white', '#ffffff33', '#ffffff'],
    ['a clear background', '#ffffff00', '#ffffff'],
])('lines over %s', (_, background, line) => {
    expect(mapLineStyle(background)).toEqual({
        '--map-line': line,
        '--map-line-edge': line === '#ffffff' ? '#000000' : '#ffffff',
    })
})
