import { mapFileName, typesFileName } from './file-name'
import type { MapDoc } from './map-state'
import type { TypesKind } from './map-text'
import {
    MAX_FILE_BYTES,
    parseFile,
    toSaved,
    toSavedCustomZones,
    toSavedObjectTypes,
    type LoadedFile,
} from './saved-map'

export function downloadFile(file: Blob, name: string): void {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    // The download only has to have started. Safari can cancel it if the address goes right away
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadText(text: string, name: string): void {
    downloadFile(new Blob([text], { type: 'application/json' }), name)
}

/** Downloads the map as a JSON file */
export function downloadMap(doc: MapDoc): void {
    downloadMapText(JSON.stringify(toSaved(doc)), doc)
}

/** Downloads a map that's already the text of a file */
export function downloadMapText(
    text: string,
    map: Pick<MapDoc, 'name' | 'grid'>,
): void {
    downloadText(text, mapFileName(map))
}

/** Only a map's object types or custom zones, as the text of a file */
export function typesText(doc: MapDoc, kind: TypesKind): string {
    return JSON.stringify(
        kind === 'objectTypes'
            ? toSavedObjectTypes(doc)
            : toSavedCustomZones(doc),
    )
}

/** Downloads object types or custom zones, to use with other maps. `name` is what the file starts with */
export function downloadTypesText({
    kind,
    name,
    text,
}: {
    kind: TypesKind
    name: string
    text: string
}): void {
    downloadText(
        text,
        typesFileName(
            { name },
            kind === 'objectTypes' ? 'object-types' : 'zones',
        ),
    )
}

/** What's in a file, or why it can't be loaded. Its name and type prove nothing, so neither is checked */
export async function readSavedFile(file: File): Promise<LoadedFile> {
    // Before reading it, so a huge file can't use up the browser's memory
    if (file.size > MAX_FILE_BYTES) return { kind: 'tooLarge' }
    try {
        const bytes = await file.arrayBuffer()
        // Strict, so a file that isn't text is rejected here
        return parseFile(
            new TextDecoder('utf-8', { fatal: true }).decode(bytes),
        )
    } catch {
        return { kind: 'notOurs' }
    }
}
