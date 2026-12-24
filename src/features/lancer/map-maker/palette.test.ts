import { describe, expect, test } from 'vitest'
import { isHexColor, numberColor, OBJECT_PALETTE } from './palette'

describe('numberColor', () => {
    test('is black on every palette color except the purple', () => {
        const white = OBJECT_PALETTE.filter(
            (color) => numberColor(color) === '#ffffff',
        )
        expect(white).toEqual(['#a855a7'])
    })

    test('switches where black and white have equal contrast', () => {
        // The switch is at a luminance of 0.179, between these two grays
        expect(numberColor('#757575')).toBe('#ffffff')
        expect(numberColor('#767676')).toBe('#000000')
    })
})

describe('isHexColor', () => {
    test('accepts only six-digit hex colors', () => {
        expect(isHexColor('#137ECE')).toBe(true)
        for (const value of ['#fff', 'red', '137ece', '#137ecez', 7, null]) {
            expect(isHexColor(value)).toBe(false)
        }
    })
})
