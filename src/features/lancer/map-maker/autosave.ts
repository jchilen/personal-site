import type { MapDoc } from './map-state'
import { restoreMap, toSaved } from './saved-map'

const STORAGE_KEY = 'map-maker-map'

/** How long to wait after the last change, so a fast drag saves once and not on every tile */
export const AUTOSAVE_DELAY_MS = 500

/** The map from the last visit, or null. Storage can be blocked or hold anything, so this never throws. */
export function loadAutosave(): MapDoc | null {
    try {
        const saved = localStorage.getItem(STORAGE_KEY)
        return saved === null ? null : restoreMap(JSON.parse(saved))
    } catch {
        return null
    }
}

function store(doc: MapDoc): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaved(doc)))
    } catch {
        // Storage is unavailable or full. The page still works, it just won't remember the map
    }
}

export type Autosave = {
    /** Saves this map once it's been left alone for a moment */
    schedule: (doc: MapDoc) => void
    /** Saves now if a save is waiting. For when the page is about to close. */
    flush: () => void
}

/** `loaded` is what's already in storage, so opening the page doesn't save it again */
export function createAutosave(loaded: MapDoc | null): Autosave {
    let latest = loaded
    let waiting: MapDoc | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    function flush(): void {
        clearTimeout(timer)
        if (waiting) store(waiting)
        waiting = null
    }

    return {
        schedule: (doc) => {
            if (doc === latest) return
            latest = doc
            waiting = doc
            clearTimeout(timer)
            timer = setTimeout(flush, AUTOSAVE_DELAY_MS)
        },
        flush,
    }
}
