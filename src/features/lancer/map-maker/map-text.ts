import { cellId } from '@/lib/grid/cells'
import type { Cell, FootprintSize, Size } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import type { StepKind } from './history'
import { gridFor, type GridKind, type GridSize, type Height } from './map-state'
import type { Thing } from './selection'
import { footprintShape } from './tools'
import { zoneLook, type ZoneKey } from './zones'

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

/** "Hab block", or "Height 2" for something without a name */
export function objectTitle({
    name,
    height,
}: Pick<MapObject, 'name' | 'height'>): string {
    return name ?? `Height ${heightLabel(height)}`
}

/** "EZ, Extraction Zone", or just the name when there's no abbreviation */
export function zoneTitle(zone: ZoneKey): string {
    const { label, name } = zoneLook(zone)
    return label === name ? name : `${label}, ${name}`
}

export function thingTitle(thing: Thing): string {
    return thing.layer === 'object'
        ? objectTitle(thing.object)
        : zoneTitle(thing.zone)
}

/** An object as it's written partway through a sentence: "Hab block" or "height 2" */
export function objectInText({
    name,
    height,
}: Pick<MapObject, 'name' | 'height'>): string {
    return name ?? `height ${heightLabel(height)}`
}

export function thingInText(thing: Thing): string {
    return thing.layer === 'object'
        ? objectInText(thing.object)
        : zoneLook(thing.zone).label
}

/** How the menu names one tile: "Just this tile of Height 2", or "...of EZ" */
export function justThisTile(thing: Thing): string {
    const whole =
        thing.layer === 'object' ? thingTitle(thing) : thingInText(thing)
    return `just this tile of ${whole}`
}

/** A footprint's size: "1 hex", "7 hexes", or "9 squares" */
export function footprintLabel(kind: GridKind, size: FootprintSize): string {
    const count = footprintShape(kind, size).cells.size
    const many = kind === 'hex' ? 'hexes' : 'squares'
    return `${count} ${count === 1 ? kind : many}`
}

/** "1 tile" or "5 tiles" */
export function tileCount(count: number): string {
    return `${count} ${count === 1 ? 'tile' : 'tiles'}`
}

/** "Undid stamp" */
export function historyMessage(
    verb: 'Undid' | 'Redid',
    kind: StepKind,
): string {
    return `${verb} ${kind}`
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
