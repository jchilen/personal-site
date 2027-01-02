import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
    AUTOSAVE_DELAY_MS,
    createAutosave,
    dismissBackup,
    loadAutosave,
    loadOpenId,
    setAside,
    undismissedBackup,
} from './autosave'
import { HOSTILE_MAPS } from './hostile-maps.fixture'
import { newMapDoc, type MapDoc } from './map-state'

const mapWithRows = (rows: number): MapDoc =>
    newMapDoc({ kind: 'square', cols: 4, rows })

const setItem = vi.fn<(key: string, value: string) => void>()
const stored = new Map<string, string>()
const timesSaved = (): number =>
    setItem.mock.calls.filter(([key]) => key === 'map-maker-map').length

beforeEach(() => {
    vi.useFakeTimers()
    stored.clear()
    setItem
        .mockReset()
        .mockImplementation((key, value) => void stored.set(key, value))
    vi.stubGlobal('localStorage', {
        setItem,
        getItem: (key: string) => stored.get(key) ?? null,
        removeItem: (key: string) => stored.delete(key),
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
            autosave.schedule(mapWithRows(rows), 'open')
            vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 1)
        }
        expect(setItem).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(timesSaved()).toBe(1)
        expect(loadAutosave().doc).toEqual(mapWithRows(3))
    })

    test('saves a waiting change straight away when flushed, and only once', () => {
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2), 'open')
        autosave.flush()
        expect(loadAutosave().doc).toEqual(mapWithRows(2))
        vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2)
        autosave.flush()
        expect(timesSaved()).toBe(1)
    })

    test('doesn’t save the map it just loaded', () => {
        const loaded = mapWithRows(2)
        const autosave = createAutosave(loaded)
        autosave.schedule(loaded, 'open')
        autosave.flush()
        expect(setItem).not.toHaveBeenCalled()
    })

    test('carries on when storage is full', () => {
        setItem.mockImplementation(() => {
            throw new Error('full')
        })
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2), 'open')
        expect(autosave.flush).not.toThrow()
    })
})

describe('the open map’s ID', () => {
    test('it’s stored with the map, and there’s a new one without it', () => {
        expect(loadOpenId()).not.toBe(loadOpenId())
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2), 'open')
        autosave.flush()
        expect(loadOpenId()).toBe('open')
    })

    test('when storage is full, it never ends up with another map', () => {
        const save = (rows: number, id: string): void => {
            const autosave = createAutosave(null)
            autosave.schedule(mapWithRows(rows), id)
            autosave.flush()
        }
        save(2, 'first')
        // There’s no room for the map, so the ID of the one that’s stored stays
        setItem.mockImplementation(() => {
            throw new Error('full')
        })
        save(3, 'second')
        expect(loadOpenId()).toBe('first')
        // There’s only room for the map
        setItem.mockImplementation((key, value) => {
            if (key !== 'map-maker-map') throw new Error('full')
            stored.set(key, value)
        })
        save(4, 'third')
        expect(loadAutosave().doc).toEqual(mapWithRows(4))
        expect(stored.has('map-maker-open-map')).toBe(false)
    })
})

describe('loading the autosave', () => {
    test('nothing saved, broken JSON, or blocked storage: no map', () => {
        expect(loadAutosave().doc).toBeNull()
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(2), 'open')
        autosave.flush()
        const [key] = stored.keys()
        stored.set(key, '{"version": 1, "gri')
        expect(loadAutosave().doc).toBeNull()
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new Error('blocked')
            },
        })
        expect(loadAutosave().doc).toBeNull()
    })
})

describe('an autosave that won’t load', () => {
    test.each(HOSTILE_MAPS.slice(1, 40))(
        '%s: it’s moved aside as it was, and reported once',
        (_, text) => {
            stored.set('map-maker-map', text)
            expect(loadAutosave()).toEqual({ doc: null, rejected: text })
            setAside(text)
            expect(stored.get('map-maker-map-backup')).toBe(text)
            expect(loadAutosave()).toEqual({ doc: null, rejected: null })
        },
    )

    test('the copy stays through later maps, until another one is rejected', () => {
        setAside('first')
        const autosave = createAutosave(null)
        autosave.schedule(mapWithRows(3), 'open')
        autosave.flush()
        expect(loadAutosave().doc).toEqual(mapWithRows(3))
        expect(stored.get('map-maker-map-backup')).toBe('first')
        setAside('second')
        expect(stored.get('map-maker-map-backup')).toBe('second')
    })

    test('it’s reported on every visit until that’s dismissed, and so is the next one', () => {
        expect(undismissedBackup()).toBeNull()
        setAside('first')
        expect(undismissedBackup()).toBe('first')
        expect(undismissedBackup()).toBe('first')
        dismissBackup()
        expect(undismissedBackup()).toBeNull()
        expect(stored.get('map-maker-map-backup')).toBe('first')
        setAside('second')
        expect(undismissedBackup()).toBe('second')
    })

    test('if there’s no room for a copy, the original stays', () => {
        stored.set('map-maker-map', '{}')
        setItem.mockImplementation(() => {
            throw new Error('Full')
        })
        setAside('{}')
        expect(stored.get('map-maker-map')).toBe('{}')
    })
})
