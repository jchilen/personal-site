import { describe, expect, test } from 'vitest'
import {
    restoreExportSettings,
    restoreMapSettings,
    restoreNewMapChoices,
} from './page-settings'

describe('restoreNewMapChoices', () => {
    test('the first time: 25 × 25, with no grid type picked', () => {
        expect(restoreNewMapChoices(null)).toEqual({
            kind: null,
            cols: 25,
            rows: 25,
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
            cols: 25,
            rows: 8,
        })
    })
})

describe('restoreMapSettings', () => {
    test('the first time: rulers follow the screen, only Draw merges, and the rest is off', () => {
        expect(restoreMapSettings('nonsense')).toEqual({
            rulers: null,
            objectNames: false,
            swapZoom: false,
            merging: 'default',
        })
    })

    test.each(['default', 'on', 'off'])(
        'brings back what was saved, including rulers turned off and merging: %s',
        (merging) => {
            const saved = {
                rulers: false,
                objectNames: true,
                swapZoom: true,
                merging,
            }
            expect(restoreMapSettings(saved)).toEqual(saved)
        },
    )

    test('a merging choice it doesn’t know becomes the default', () => {
        for (const merging of ['ON', true, null, ['on']])
            expect(restoreMapSettings({ merging }).merging).toBe('default')
    })
})

test('export choices: anything missing or broken gets its default', () => {
    const defaults = {
        format: 'png',
        gridLines: true,
        borders: true,
        transparentBackground: false,
        zones: true,
        labels: false,
        objectNames: false,
    }
    for (const saved of [null, 'x', { format: 'gif', zones: 'no', labels: 1 }])
        expect(restoreExportSettings(saved)).toEqual(defaults)
    const chosen = {
        format: 'svg',
        gridLines: false,
        borders: false,
        transparentBackground: true,
        zones: false,
        labels: true,
        objectNames: true,
    }
    expect(restoreExportSettings(chosen)).toEqual(chosen)
})
