import type { MapDoc } from './map-state'
import { parseMap, toSaved } from './saved-map'

const STORAGE_KEY = 'map-maker-map'
/** The open map's ID among the saved maps, which a map file has no place for */
const OPEN_KEY = 'map-maker-open-map'
/** Where an autosave that didn't load is kept, until another one replaces it */
const BACKUP_KEY = 'map-maker-map-backup'

/** Set once the message about the backup is dismissed, and cleared when there's a new one */
const DISMISSED_KEY = 'map-maker-map-backup-dismissed'

/** How long to wait after the last change, so a fast drag saves once and not on every tile */
export const AUTOSAVE_DELAY_MS = 500

export type LastVisit = {
    /** Null on a first visit, or if the autosave didn't load */
    doc: MapDoc | null
    /** An autosave that didn't load, exactly as it was stored */
    rejected: string | null
}

/**
 * The map from the last visit. Storage can be blocked or hold anything, so this never throws. It gets the
 * same checks as a file
 */
export function loadAutosave(): LastVisit {
    try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (saved === null) return { doc: null, rejected: null }
        const { doc } = parseMap(saved)
        return doc ? { doc, rejected: null } : { doc: null, rejected: saved }
    } catch {
        return { doc: null, rejected: null }
    }
}

/** Moves an autosave that didn't load out of the way, so the page can start clean */
export function setAside(rejected: string): void {
    try {
        localStorage.setItem(BACKUP_KEY, rejected)
        localStorage.removeItem(DISMISSED_KEY)
        localStorage.removeItem(STORAGE_KEY)
    } catch {
        // Storage is full, so it stays where it is until there's a new map to save
    }
}

/**
 * A map that was moved aside, until its message is dismissed. The page can close or reload before
 * anyone has read that message, and then it's the only sign of where the map went
 */
export function undismissedBackup(): string | null {
    try {
        return localStorage.getItem(DISMISSED_KEY) === null
            ? localStorage.getItem(BACKUP_KEY)
            : null
    } catch {
        return null
    }
}

/** The backup itself stays */
export function dismissBackup(): void {
    try {
        localStorage.setItem(DISMISSED_KEY, 'true')
    } catch {
        // Storage is full, so the message comes back on the next visit
    }
}

/** The ID the open map had on the last visit. Without one, it gets a new one */
export function loadOpenId(): string {
    try {
        return localStorage.getItem(OPEN_KEY) ?? crypto.randomUUID()
    } catch {
        return crypto.randomUUID()
    }
}

function store(doc: MapDoc, id: string): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaved(doc)))
    } catch {
        // Storage is unavailable or full. The page still works, it just won't remember the map. The ID
        // stays too, since it goes with the map that's still there
        return
    }
    storeOpenId(id)
}

function forgetOpenId(): void {
    try {
        localStorage.removeItem(OPEN_KEY)
    } catch {
        // Storage is blocked, so there's nothing there either
    }
}

/** Only for when the map it belongs to is the one in storage */
export function storeOpenId(id: string): void {
    try {
        localStorage.setItem(OPEN_KEY, id)
    } catch {
        // With another map's ID, this one would be saved over that one
        forgetOpenId()
    }
}

export type Autosave = {
    /** Saves this map once it's been left alone for a moment */
    schedule: (doc: MapDoc, id: string) => void
    /** Saves now if a save is waiting. For when the page is about to close. */
    flush: () => void
}

/** `loaded` is what's already in storage, so opening the page doesn't save it again */
export function createAutosave(loaded: MapDoc | null): Autosave {
    let latest = loaded
    let waiting: { doc: MapDoc; id: string } | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    function flush(): void {
        clearTimeout(timer)
        if (waiting) store(waiting.doc, waiting.id)
        waiting = null
    }

    return {
        schedule: (doc, id) => {
            if (doc === latest) return
            latest = doc
            waiting = { doc, id }
            clearTimeout(timer)
            timer = setTimeout(flush, AUTOSAVE_DELAY_MS)
        },
        flush,
    }
}
