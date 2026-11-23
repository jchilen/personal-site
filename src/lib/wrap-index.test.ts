import { describe, expect, it } from 'vitest'
import { wrapIndex } from './wrap-index'

describe('wrapIndex', () => {
    it('leaves an index inside the list alone', () => {
        expect(wrapIndex(0, 9)).toBe(0)
        expect(wrapIndex(4, 9)).toBe(4)
        expect(wrapIndex(8, 9)).toBe(8)
    })

    it('goes back to the start after the end', () => {
        expect(wrapIndex(9, 9)).toBe(0)
        expect(wrapIndex(10, 9)).toBe(1)
    })

    it('goes to the end before the start', () => {
        expect(wrapIndex(-1, 9)).toBe(8)
        expect(wrapIndex(-2, 9)).toBe(7)
    })

    it('stays put in a list of one', () => {
        expect(wrapIndex(1, 1)).toBe(0)
        expect(wrapIndex(-1, 1)).toBe(0)
    })
})
