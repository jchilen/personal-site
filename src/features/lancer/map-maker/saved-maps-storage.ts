import type { MapDoc } from './map-state'
import { toSaved } from './saved-map'
import { answer, everything, withStores } from './saved-database'
import {
    copyName,
    isPresent,
    MAX_SAVED,
    readEntry,
    savingStatus,
    type SavedMapEntry,
    type SavingStatus,
} from './saved-maps'

// Saved maps in the browser's database. Each of these fails if the browser refuses

async function entriesIn(maps: IDBObjectStore): Promise<SavedMapEntry[]> {
    return (await everything(maps)).map(readEntry).filter(isPresent)
}

export function listMaps(): Promise<SavedMapEntry[]> {
    return withStores(['maps'], 'readonly', ({ maps }) => entriesIn(maps))
}

async function textIn(
    files: IDBObjectStore,
    id: string,
): Promise<string | null> {
    const file = await answer(files.get(id))
    return typeof file === 'object' &&
        file !== null &&
        'text' in file &&
        typeof file.text === 'string'
        ? file.text
        : null
}

/** A saved map as the text of its file. Null if it's gone */
export function readMapText(id: string): Promise<string | null> {
    return withStores(['mapFiles'], 'readonly', ({ mapFiles }) =>
        textIn(mapFiles, id),
    )
}

type MapStores = Record<'maps' | 'mapFiles', IDBObjectStore>

async function put(
    { maps, mapFiles }: MapStores,
    id: string,
    { name, grid }: MapDoc,
    text: string,
): Promise<void> {
    const entry: SavedMapEntry = { id, name, savedAt: Date.now(), grid }
    await answer(maps.put(entry))
    await answer(mapFiles.put({ id, text }))
}

/**
 * Saves the open map if its name allows it, or says why it didn't. It looks at what's stored, and not
 * at what this tab knows about, since another one can have saved a map with that name
 */
export function saveMap(
    id: string,
    doc: MapDoc,
): Promise<{ status: SavingStatus; isChanged: boolean }> {
    const text = JSON.stringify(toSaved(doc))
    return withStores(['maps', 'mapFiles'], 'readwrite', async (stores) => {
        const saved = await entriesIn(stores.maps)
        const status = savingStatus({ id, name: doc.name }, saved)
        // Opening a map doesn't count as saving it again
        const isChanged =
            status.kind === 'saving' &&
            (await textIn(stores.mapFiles, id)) !== text
        if (isChanged) await put(stores, id, doc, text)
        return { status, isChanged }
    })
}

/** Saves a map as a new one, unless there's no room */
export function saveCopy(doc: MapDoc): Promise<void> {
    return withStores(['maps', 'mapFiles'], 'readwrite', async (stores) => {
        const saved = await entriesIn(stores.maps)
        if (saved.length >= MAX_SAVED) return
        const copy = { ...doc, name: copyName(doc.name, saved) }
        const text = JSON.stringify(toSaved(copy))
        await put(stores, crypto.randomUUID(), copy, text)
    })
}

export function deleteMap(id: string): Promise<void> {
    return withStores(['maps', 'mapFiles'], 'readwrite', async (stores) => {
        await answer(stores.maps.delete(id))
        await answer(stores.mapFiles.delete(id))
    })
}
