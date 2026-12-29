import { mapFileName } from './file-name'
import type { MapDoc } from './map-state'
import { MAX_FILE_BYTES, parseMap, toSaved, type LoadedMap } from './saved-map'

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

/** The map in a file, or why it can't be loaded. Its name and type prove nothing, so neither is checked */
export async function readMapFile(file: File): Promise<LoadedMap> {
    // Before reading it, so a huge file can't use up the browser's memory
    if (file.size > MAX_FILE_BYTES) return { problem: 'tooLarge' }
    try {
        const bytes = await file.arrayBuffer()
        // Strict, so a file that isn't text is rejected here
        return parseMap(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
        return { problem: 'notAMap' }
    }
}
