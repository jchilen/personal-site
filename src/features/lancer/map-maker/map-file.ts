import { mapFileName } from './file-name'
import type { MapDoc } from './map-state'
import { restoreMap, toSaved } from './saved-map'

export function downloadFile(file: Blob, name: string): void {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    // The download only has to have started. Safari can cancel it if the address goes right away
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Downloads the map as a JSON file */
export function downloadMap(doc: MapDoc): void {
    const file = new Blob([JSON.stringify(toSaved(doc))], {
        type: 'application/json',
    })
    downloadFile(file, mapFileName(doc))
}

/** The map in a file, or null if it isn't one from this page */
export async function readMapFile(file: File): Promise<MapDoc | null> {
    try {
        return restoreMap(JSON.parse(await file.text()))
    } catch {
        return null
    }
}
