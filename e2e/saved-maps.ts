import { expect, type Page } from '@playwright/test'

/** What's in the browser's list of saved maps, by name, each as the text of its file */
export async function savedMaps(page: Page): Promise<Record<string, string>> {
    return page
        .evaluate(
            () =>
                new Promise<Record<string, string>>((resolve, reject) => {
                    const request = indexedDB.open('map-maker')
                    request.onerror = () => reject(request.error)
                    // Not made yet, so leave that to the page
                    request.onupgradeneeded = () => request.transaction?.abort()
                    request.onsuccess = () => {
                        const database = request.result
                        const stores = database.transaction([
                            'maps',
                            'mapFiles',
                        ])
                        const maps = stores.objectStore('maps').getAll()
                        const files = stores.objectStore('mapFiles').getAll()
                        stores.oncomplete = () => {
                            database.close()
                            const texts = new Map(
                                files.result.map(({ id, text }) => [id, text]),
                            )
                            resolve(
                                Object.fromEntries(
                                    maps.result.map(({ id, name }) => [
                                        name,
                                        texts.get(id),
                                    ]),
                                ),
                            )
                        }
                    }
                }),
        )
        .catch(() => ({}))
}

/** Checks the names in the list, in any order */
export async function expectSavedMaps(
    page: Page,
    names: string[],
): Promise<void> {
    await expect
        .poll(async () => Object.keys(await savedMaps(page)).sort())
        .toEqual([...names].sort())
}

type Seed = { name: string; map: object; savedAt?: number }

/**
 * Fills the browser's list before the page opens. It uses the page's own database, so call it after
 * openMap, then reload
 */
export async function seedSavedMaps(page: Page, seeds: Seed[]): Promise<void> {
    await page.evaluate(
        (all) =>
            new Promise<void>((resolve, reject) => {
                const request = indexedDB.open('map-maker')
                request.onerror = () => reject(request.error)
                request.onsuccess = () => {
                    const database = request.result
                    const stores = database.transaction(
                        ['maps', 'mapFiles'],
                        'readwrite',
                    )
                    all.forEach(({ name, map, savedAt = Date.now() }, i) => {
                        const id = `seed-${i}`
                        const file = { ...map, name }
                        stores.objectStore('maps').put({
                            id,
                            name,
                            savedAt,
                            grid: 'grid' in map ? map.grid : null,
                        })
                        stores
                            .objectStore('mapFiles')
                            .put({ id, text: JSON.stringify(file) })
                    })
                    stores.oncomplete = () => {
                        database.close()
                        resolve()
                    }
                    stores.onerror = () => reject(stores.error)
                }
            }),
        seeds,
    )
    await page.reload()
    await expect(page.getByRole('application')).toBeVisible()
}

/** 50 saved maps, the most there can be */
export const fullList = (map: object): Seed[] =>
    Array.from({ length: 50 }, (_, i) => ({ name: `Map ${i + 1}`, map }))

/** Makes the browser refuse to store anything in its database */
export async function refuseToStore(page: Page): Promise<void> {
    await page.evaluate(() => {
        IDBObjectStore.prototype.put = () => {
            throw new DOMException('No room', 'QuotaExceededError')
        }
    })
}
