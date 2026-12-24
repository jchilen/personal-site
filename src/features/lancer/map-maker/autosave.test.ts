import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AUTOSAVE_DELAY_MS, createAutosave, loadAutosave } from './autosave'
import { newMapDoc, type MapDoc } from './map-state'

const mapWithRows = (rows: number): MapDoc =>
    newMapDoc({ kind: 'square', cols: 4, rows })

const setItem = vi.fn<(key: string, value: string) => void>()
const stored = new Map<string, string>()

beforeEach(() => {
    vi.useFakeTimers()
    stored.clear()
    setItem
        .mockReset()
        .mockImplementation((key, value) => void stored.set(key, value))
    vi.stubGlobal('localStorage', {
        setItem,
        getItem: (key: string) => stored.get(key) ?? null,
    })
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('autosave', () => {
    test('saves once, after the last of several quick changes', () => {
        const autosave = createAutosave(null)
        for (const rows of [1, 2, 3]) {
            autosave.schedule(mapWithRows(rows))
            vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 1)
        }
        expect(setItem).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(setItem).toHaveBeenCalledOnce()
        expect(loadAutosave()).toEqual(mapWithRows(3))
    })

    test('saves a waiting change straight away when flushed, and only once', () => {
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2))
        autosave.flush()
        expect(loadAutosave()).toEqual(mapWithRows(2))
        vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2)
        autosave.flush()
        expect(setItem).toHaveBeenCalledOnce()
    })

    test('doesn’t save the map it just loaded', () => {
        const loaded = mapWithRows(2)
        const autosave = createAutosave(loaded)
        autosave.schedule(loaded)
        autosave.flush()
        expect(setItem).not.toHaveBeenCalled()
    })

    test('carries on when storage is full', () => {
        setItem.mockImplementation(() => {
            throw new Error('full')
        })
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2))
        expect(autosave.flush).not.toThrow()
    })
})

describe('loading the autosave', () => {
    test('nothing saved, broken JSON, or blocked storage: no map', () => {
        expect(loadAutosave()).toBeNull()
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2))
        autosave.flush()
        const [key] = stored.keys()
        stored.set(key, '{"version": 1, "gri')
        expect(loadAutosave()).toBeNull()
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new Error('blocked')
            },
        })
        expect(loadAutosave()).toBeNull()
    })
})
