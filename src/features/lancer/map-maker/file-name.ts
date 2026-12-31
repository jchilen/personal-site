import { MAX_MAP_NAME_LENGTH, type GridSize, type MapDoc } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'

/** What a file is called when its map has no name */
export const DEFAULT_FILE_NAME = 'map'

// Letters that aren't a plain letter with an accent on top, so taking accents off doesn't help
const PLAIN_LETTERS: ReadonlyMap<string, string> = new Map([
    ['ł', 'l'],
    ['ø', 'o'],
    ['đ', 'd'],
    ['ð', 'd'],
    ['ħ', 'h'],
    ['ŧ', 't'],
    ['ı', 'i'],
    ['ß', 'ss'],
    ['æ', 'ae'],
    ['œ', 'oe'],
    ['þ', 'th'],
])

/**
 * A map's name as the start of a file name: "Frontiers: Ep. 3" becomes "frontiers-ep-3". Only plain
 * letters, digits and hyphens, since Foundry and web servers can trip over anything else
 */
export function safeFileName(name: string): string {
    const plain = [...name.toLowerCase()]
        .map((letter) => PLAIN_LETTERS.get(letter) ?? letter)
        .join('')
        // Splits é into e and its accent, which is then dropped with everything else
        .normalize('NFD')
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-/, '')
    return (
        plain.slice(0, MAX_MAP_NAME_LENGTH).replace(/-$/, '') ||
        DEFAULT_FILE_NAME
    )
}

function sizeInName({ kind, cols, rows }: GridSize): string {
    return `${kind}-${cols}x${rows}`
}

/** "frontiers-ep-3-hex-30x30.json" */
export function mapFileName({ name, grid }: MapDoc): string {
    return `${safeFileName(name)}-${sizeInName(grid)}.json`
}

/** "frontiers-ep-3-object-types.json". The map's size has nothing to do with these */
export function typesFileName(
    { name }: Pick<MapDoc, 'name'>,
    types: 'object-types' | 'zones',
): string {
    return `${safeFileName(name)}-${types}.json`
}

/** "frontiers-ep-3-hex-50x50-87px.png". It only gives the tile size if it isn't the usual one */
export function imageFileName(
    { name, grid }: MapDoc,
    format: string,
    tileSize: number,
): string {
    const tiles = tileSize === EXPORT_TILE_SIZE ? '' : `-${tileSize}px`
    return `${safeFileName(name)}-${sizeInName(grid)}${tiles}.${format}`
}
