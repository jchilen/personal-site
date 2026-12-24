import { describe, expect, test } from 'vitest'
import { restoreMapSettings, restoreNewMapChoices } from './page-settings'

describe('restoreNewMapChoices', () => {
    test('the first time: 30 × 30, with no grid type picked', () => {
        expect(restoreNewMapChoices(null)).toEqual({
            kind: null,
            cols: 30,
            rows: 30,
        })
    })

    test('brings back what was saved', () => {
        const saved = { kind: 'square', cols: 12, rows: 50 }
        expect(restoreNewMapChoices(saved)).toEqual(saved)
    })

    test('replaces only the broken parts', () => {
        expect(
            restoreNewMapChoices({ kind: 'triangle', cols: 51, rows: 8 }),
        ).toEqual({
            kind: null,
            cols: 30,
            rows: 8,
        })
    })
})

describe('restoreMapSettings', () => {
    test('the first time: rulers follow the screen, and zoom isn’t swapped', () => {
        expect(restoreMapSettings('nonsense')).toEqual({
            rulers: null,
            swapZoom: false,
        })
    })

    test('brings back what was saved, including rulers turned off', () => {
        const saved = { rulers: false, swapZoom: true }
        expect(restoreMapSettings(saved)).toEqual(saved)
    })
})
