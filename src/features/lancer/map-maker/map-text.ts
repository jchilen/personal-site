import type { Size } from '@/lib/grid/types'
import { gridFor, type GridSize, type Height } from './map-state'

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
