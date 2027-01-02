import type { GridSize, MapDoc } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { cleanName } from './names'

// Windows allows the fewest, so what it takes works everywhere
const NOT_IN_FILE_NAMES = /[\\/:*?"<>|]/g

/** A name as the start of a file name: "Frontiers: Ep. 3" becomes "Frontiers Ep. 3" */
export function safeFileName(name: string): string {
    return (
        cleanName(name, Infinity)
            .replace(NOT_IN_FILE_NAMES, '')
            .replace(/\s+/g, ' ')
            // A dot at the start hides a file, and Windows drops one at the end
            .replace(/^[. ]+|[. ]+$/g, '') || 'map'
    )
}

function sizeInName({ kind, cols, rows }: GridSize): string {
    return `${kind}-${cols}x${rows}`
}

/** "Frontiers Ep. 3-hex-30x30.json" */
export function mapFileName({
    name,
    grid,
}: Pick<MapDoc, 'name' | 'grid'>): string {
    return `${safeFileName(name)}-${sizeInName(grid)}.json`
}

/** "Frontiers Ep. 3-object-types.json". The map's size has nothing to do with these */
export function typesFileName(
    { name }: Pick<MapDoc, 'name'>,
    types: 'object-types' | 'zones',
): string {
    return `${safeFileName(name)}-${types}.json`
}

/** "Frontiers Ep. 3-hex-50x50-87px.png". It only gives the tile size if it isn't the usual one */
export function imageFileName(
    { name, grid }: MapDoc,
    format: string,
    tileSize: number,
): string {
    const tiles = tileSize === EXPORT_TILE_SIZE ? '' : `-${tileSize}px`
    return `${safeFileName(name)}-${sizeInName(grid)}${tiles}.${format}`
}
