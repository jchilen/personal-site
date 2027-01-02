import type { TypesKind } from './map-text'
import { parseFile, type ObjectType, type ZoneType } from './saved-map'
import { answer, everything, withStores } from './saved-database'
import { findNamed, isPresent, isRecord, MAX_SAVED } from './saved-maps'

// Saved sets of object types and of custom zones, in the browser's database. Each of these fails if
// the browser refuses

type StoredSet = {
    id: string
    name: string
    /** In milliseconds, like Date.now() */
    savedAt: number
    /** The same as in a downloaded file */
    text: string
}

export type SavedSet = StoredSet &
    (
        | { kind: 'objectTypes'; types: readonly ObjectType[] }
        | { kind: 'customZones'; types: readonly ZoneType[] }
    )

/** A set from storage, which can hold anything. Null if it isn't one of this kind */
function readSet(value: unknown, kind: TypesKind): SavedSet | null {
    if (!isRecord(value)) return null
    const { id, name, savedAt, text } = value
    if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof savedAt !== 'number' ||
        typeof text !== 'string'
    )
        return null
    const file = parseFile(text)
    const stored = { id, name, savedAt, text }
    if (file.kind === 'objectTypes' && file.kind === kind)
        return { ...stored, ...file }
    if (file.kind === 'customZones' && file.kind === kind)
        return { ...stored, ...file }
    return null
}

async function setsIn(
    store: IDBObjectStore,
    kind: TypesKind,
): Promise<SavedSet[]> {
    return (await everything(store))
        .map((value) => readSet(value, kind))
        .filter(isPresent)
}

export function listSets(kind: TypesKind): Promise<SavedSet[]> {
    return withStores([kind], 'readonly', (stores) =>
        setsIn(stores[kind], kind),
    )
}

/** How saving or renaming a set went. If another set has the name, it gives that as it's written there */
export type SetResult = { kind: 'saved' | 'full' } | TakenName
type TakenName = { kind: 'taken'; name: string }

/** Saves a set under a name. One that already has the name is only replaced if that's been agreed to */
export function saveSet(
    kind: TypesKind,
    { name, text }: Pick<StoredSet, 'name' | 'text'>,
    canReplace: boolean,
): Promise<SetResult> {
    return withStores([kind], 'readwrite', async (stores) => {
        const sets = await setsIn(stores[kind], kind)
        const old = findNamed(sets, name)
        if (old && !canReplace) return { kind: 'taken', name: old.name }
        if (!old && sets.length >= MAX_SAVED) return { kind: 'full' }
        const set: StoredSet = {
            id: old?.id ?? crypto.randomUUID(),
            name,
            savedAt: Date.now(),
            text,
        }
        await answer(stores[kind].put(set))
        return { kind: 'saved' }
    })
}

/** Renames a set, unless another one has the name */
export function renameSet(
    kind: TypesKind,
    id: string,
    name: string,
): Promise<SetResult> {
    return withStores([kind], 'readwrite', async (stores) => {
        const sets = await setsIn(stores[kind], kind)
        const other = findNamed(
            sets.filter((set) => set.id !== id),
            name,
        )
        if (other) return { kind: 'taken', name: other.name }
        const set = sets.find((one) => one.id === id)
        if (set) {
            const { savedAt, text } = set
            const renamed: StoredSet = { id, name, savedAt, text }
            await answer(stores[kind].put(renamed))
        }
        return { kind: 'saved' }
    })
}

export function deleteSet(kind: TypesKind, id: string): Promise<void> {
    return withStores([kind], 'readwrite', async (stores) => {
        await answer(stores[kind].delete(id))
    })
}
