import { cellId } from '@/lib/grid/cells'
import type { Cell, Size } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import { gridFor, type GridSize, type Height } from './map-state'
import { zoneLook } from './zones'

/** Pixels per hex, flat side to flat side, or per square. Foundry's grid size is 100 by default */
export const EXPORT_TILE_SIZE = 100

/** "30 × 30 hex map" */
export function mapSizeLabel({ kind, cols, rows }: GridSize): string {
    return `${cols} × ${rows} ${kind} map`
}

/** "3,050 × 2,627 px" */
export function pixelSizeLabel({ width, height }: Size): string {
    const format = (pixels: number): string => pixels.toLocaleString('en-US')
    return `${format(width)} × ${format(height)} px`
}

/** The size of the image a map exports as */
export function exportSizeLabel(size: GridSize): string {
    return pixelSizeLabel(gridFor(size).pixelSize(EXPORT_TILE_SIZE))
}

/** A height as it's written on the map: "½", "2", or "∞" */
export function heightLabel(height: Height): string {
    if (height === 'half') return '½'
    if (height === 'infinite') return '∞'
    return String(height)
}

/** What a screen reader says for a tile: "12, 7, empty" or "12, 7, Hab block, height 2, EZ" */
export function describeTile(
    cell: Cell,
    objects: readonly MapObject[],
    areas: readonly ZoneArea[],
): string {
    const id = cellId(cell)
    const object = objects.find(({ cells }) => cells.has(id))
    const contents = [
        ...(object?.name ? [object.name] : []),
        ...(object ? [`height ${heightLabel(object.height)}`] : []),
        ...areas
            .filter(({ cells }) => cells.has(id))
            .map(({ zone }) => zoneLook(zone).label),
    ]
    const summary = contents.length > 0 ? contents.join(', ') : 'empty'
    return `${cell.col}, ${cell.row}, ${summary}`
}
