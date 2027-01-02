import { isOneOf } from '@/lib/one-of'
import {
    GRID_KINDS,
    isMapLength,
    MAX_MAP_NAME_LENGTH,
    UNTITLED,
    type GridSize,
} from './map-state'
import { cleanName } from './names'

// The rules for what's saved in this browser, apart from storing it

/** The most saved maps, and the most saved sets of each kind */
export const MAX_SAVED = 50

/** What the list shows about a saved map */
export type SavedMapEntry = {
    /** The open map has the same one, so renaming it renames its saved map */
    id: string
    name: string
    /** In milliseconds, like Date.now() */
    savedAt: number
    grid: GridSize
}

/** The same for two names that only differ in case or in the spaces around them */
function nameKey(name: string): string {
    return name.trim().normalize('NFC').toLowerCase()
}

/** The first with this name, if there is one */
export function findNamed<T extends { name: string }>(
    saved: readonly T[],
    name: string,
): T | undefined {
    const key = nameKey(name)
    return saved.find((item) => nameKey(item.name) === key)
}

export function isUntitled(name: string): boolean {
    return nameKey(name) === nameKey(UNTITLED)
}

/** Whether a map saves itself into the list, or why it doesn't */
export type SavingStatus =
    | { kind: 'saving' }
    | { kind: 'untitled' }
    /** Another saved map has the name, as it's written there */
    | { kind: 'taken'; name: string }
    /** There's no room for one more */
    | { kind: 'full' }

/** Whether a map can be saved: it already is, or there aren't 50 others */
export function hasRoom(id: string, saved: readonly SavedMapEntry[]): boolean {
    return saved.length < MAX_SAVED || saved.some((entry) => entry.id === id)
}

export function savingStatus(
    { id, name }: { id: string; name: string },
    saved: readonly SavedMapEntry[],
): SavingStatus {
    if (isUntitled(name)) return { kind: 'untitled' }
    const other = findNamed(
        saved.filter((entry) => entry.id !== id),
        name,
    )
    if (other) return { kind: 'taken', name: other.name }
    return { kind: hasRoom(id, saved) ? 'saving' : 'full' }
}

/** A name with an ending, like "Warehouse 2". A long one is cut, so the ending always fits */
export function withEnding(
    name: string,
    ending: string,
    maxLength: number,
): string {
    return cleanName(name, maxLength - ending.length).trimEnd() + ending
}

/** "Warehouse copy", or "Warehouse copy 2" if there's one already */
export function copyName(
    name: string,
    saved: readonly { name: string }[],
): string {
    for (let number = 1; ; number++) {
        const ending = number === 1 ? ' copy' : ` copy ${number}`
        const copy = withEnding(name, ending, MAX_MAP_NAME_LENGTH)
        if (!findNamed(saved, copy)) return copy
    }
}

/** The most recently saved first */
export function newestFirst<T extends { savedAt: number }>(
    saved: readonly T[],
): T[] {
    return saved.toSorted((a, b) => b.savedAt - a.savedAt)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/** What's stored about a saved map, or null if it isn't that. Browser storage can hold anything */
export function readEntry(value: unknown): SavedMapEntry | null {
    if (!isRecord(value) || !isRecord(value.grid)) return null
    const { id, name, savedAt } = value
    const { kind, cols, rows } = value.grid
    if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof savedAt !== 'number' ||
        !isOneOf(kind, GRID_KINDS) ||
        !isMapLength(cols) ||
        !isMapLength(rows)
    )
        return null
    return { id, name, savedAt, grid: { kind, cols, rows } }
}

export function isPresent<T>(value: T | null): value is T {
    return value !== null
}
