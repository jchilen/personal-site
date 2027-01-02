// What people save in this browser, in IndexedDB. Unlike localStorage, which the whole site shares and
// which holds about 5 MB, it has room for many large maps. Every function here fails if the browser
// refuses, which the callers handle

const DATABASE = 'map-maker'
const VERSION = 1

const STORES = [
    // What the list shows about each saved map
    'maps',
    // The maps themselves, as the text of their files, so listing them doesn't read them
    'mapFiles',
    // Sets of object types and of custom zones, also as the text of their files
    'objectTypes',
    'customZones',
] as const
export type StoreName = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DATABASE, VERSION)
        request.onupgradeneeded = () => {
            for (const name of STORES)
                request.result.createObjectStore(name, { keyPath: 'id' })
        }
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
            const database = request.result
            // Lets a newer version of this page, open in another tab, change the stores
            database.onversionchange = () => {
                database.close()
                opening = null
            }
            // The browser can close it, like when someone clears their browsing data
            database.onclose = () => {
                opening = null
            }
            resolve(database)
        }
    }).catch((error: unknown) => {
        // So the next try opens it again
        opening = null
        throw error
    })
    return opening
}

/** An IndexedDB request as a promise. What was stored can be anything, so it has to be checked */
export function answer(request: IDBRequest): Promise<unknown> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

/** Everything in a store */
export async function everything(
    store: IDBObjectStore,
): Promise<readonly unknown[]> {
    const all = await answer(store.getAll())
    return Array.isArray(all) ? all : []
}

/**
 * Runs some reads and writes that all happen or none do, and gives their result once it's really
 * stored. Changes from another tab wait until they're done, so a check and the write after it can't
 * be split. `run` can only wait for requests to the stores
 */
export async function withStores<Names extends StoreName, Result>(
    names: readonly Names[],
    mode: 'readonly' | 'readwrite',
    run: (stores: Record<Names, IDBObjectStore>) => Promise<Result>,
): Promise<Result> {
    const database = await openDatabase()
    const transaction = database.transaction(names, mode)
    const done = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
    })
    // It's waited for below, unless `run` fails first
    done.catch(() => undefined)
    const stores = Object.fromEntries(
        names.map((name) => [name, transaction.objectStore(name)]),
    ) as Record<Names, IDBObjectStore>
    try {
        const result = await run(stores)
        await done
        return result
    } catch (error) {
        try {
            transaction.abort()
        } catch {
            // It already ended
        }
        throw error
    }
}
