import { cellId } from '@/lib/grid/cells'
import type { Cell, Size } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import type { StepKind } from './history'
import type { TypesToAdd } from './legend'
import {
    gridFor,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    type GridKind,
    type GridSize,
    type Height,
    type LegendType,
    type TileFill,
} from './map-state'
import type { ImageFormat } from './page-settings'
import type { FileKind, LoadedFile } from './saved-map'
import type { Rotation, Turned } from './rotation'
import type { Selected, Thing } from './selection'
import { footprintShape, type Footprint } from './tools'
import { zoneLook, type ZoneKey } from './zones'

/** Pixels per hex, flat side to flat side, or per square. Foundry's grid size is 100 by default */
export const EXPORT_TILE_SIZE = 100

/** "30 × 30 hex map" */
export function mapSizeLabel(size: GridSize): string {
    return mapSizeWords(size).join(' ')
}

/** The same in its two halves, for where there's only room for the first */
export function mapSizeWords({ kind, cols, rows }: GridSize): [string, string] {
    return [`${cols} × ${rows}`, `${kind} map`]
}

/** "3,050 × 2,627 px" */
export function pixelSizeLabel({ width, height }: Size): string {
    const format = (pixels: number): string => pixels.toLocaleString('en-US')
    return `${format(width)} × ${format(height)} px`
}

/** The size of the image a map exports as */
export function exportSizeLabel(
    size: GridSize,
    tileSize = EXPORT_TILE_SIZE,
): string {
    return pixelSizeLabel(gridFor(size).pixelSize(tileSize))
}

export type TypesKind = Exclude<FileKind, 'map'>

const TYPES_WORDS = {
    objectTypes: {
        one: 'object type',
        heading: 'Objects',
        max: MAX_LEGEND_TYPES,
    },
    customZones: {
        one: 'custom zone',
        heading: 'Zones',
        max: MAX_CUSTOM_ZONE_TYPES,
    },
} as const satisfies Record<TypesKind, unknown>

/** Why a file wasn't loaded, for whoever wanted a map or only some types from it */
export function loadProblem(
    file: LoadedFile,
    wanted: FileKind,
    hasMap: boolean,
): string {
    const kind = file.kind === 'newerVersion' ? file.of : file.kind
    if ((kind === 'objectTypes' || kind === 'customZones') && kind !== wanted) {
        const { one, heading } = TYPES_WORDS[kind]
        // The icons aren't there until there's a map
        const how = hasMap ? 'Load' : 'Make a map first, then load'
        return `That file only has ${one}s. ${how} them with the icon next to ${heading}.`
    }
    const isMap = wanted === 'map'
    if (file.kind === 'newerVersion')
        return `That ${kind === 'map' ? 'map' : 'file'} was saved by a newer version of this page.`
    if (file.kind === 'tooLarge')
        return isMap
            ? 'That file is too large to be a map.'
            : 'That file is too large to be from this page.'
    return isMap
        ? "That file isn't a map from this page."
        : `That file doesn't have ${TYPES_WORDS[wanted].one}s from this page.`
}

/** What loading types from a file did: "Added 3 object types. 2 were already here." */
export function addedTypesText(
    kind: TypesKind,
    { added, alreadyHere, noRoom }: TypesToAdd<unknown>,
): string {
    const { one, max } = TYPES_WORDS[kind]
    const were = (count: number): string =>
        `${count} ${count === 1 ? 'was' : 'were'}`
    if (added.length + alreadyHere + noRoom === 0)
        return `That file has no ${one}s.`
    return [
        ...(added.length > 0 ? [`Added ${counted(added.length, one)}.`] : []),
        ...(added.length + noRoom === 0 ? [`No new ${one}s.`] : []),
        ...(alreadyHere > 0 ? [`${were(alreadyHere)} already here.`] : []),
        ...(noRoom > 0
            ? [
                  `${were(noRoom)} skipped, since there can't be more than ${max} ${one}s.`,
              ]
            : []),
    ].join(' ')
}

export const IMAGE_FORMAT_NAMES: Record<ImageFormat, string> = {
    png: 'PNG',
    webp: 'WebP',
    svg: 'SVG',
}

/** What to do about an image that had to be smaller than usual */
export function smallerImageNote(kind: GridKind, tileSize: number): string {
    return `This browser can't make an image this large. This one is ${tileSize} px per ${kind}, so set the Foundry grid size to ${tileSize}, or export SVG for full size.`
}

/** A height as it's written on the map: "½", "2", "−2" with a true minus sign, or "∞" */
export function heightLabel(height: Height): string {
    if (height === 'half') return '½'
    if (height === 'negativeHalf') return '−½'
    if (height === 'infinite') return '∞'
    return String(height).replace('-', '−')
}

/** "2", or "2–3" for several things of different heights. With a minus sign in it, "−2 to 3" */
export function heightRangeLabel(heights: readonly Height[]): string {
    const inOrder = heights.toSorted((a, b) => tallness(a) - tallness(b))
    const lowest = heightLabel(inOrder[0])
    const highest = heightLabel(inOrder[inOrder.length - 1])
    if (lowest === highest) return lowest
    // The lowest has one if either does
    return lowest.startsWith('−')
        ? `${lowest} to ${highest}`
        : `${lowest}–${highest}`
}

function tallness(height: Height): number {
    if (height === 'half') return 0.5
    if (height === 'negativeHalf') return -0.5
    return height === 'infinite' ? Infinity : height
}

/** "Height 2" */
export function heightTitle(height: Height): string {
    return `Height ${heightLabel(height)}`
}

type Named = Pick<TileFill, 'name' | 'height'> & {
    footprint?: LegendType['footprint']
}

/**
 * What a type or piece is called until it's given a name: "Size 2" if its footprint matches, or
 * "Height 2". In Lancer, a size comes with a footprint and a height doesn't, and no size is below zero
 */
export function autoName({ height, footprint }: Omit<Named, 'name'>): string {
    // Sizes ½ and 1 both take one tile
    const size = height === 'half' ? 1 : height
    return size === footprint
        ? `Size ${heightLabel(height)}`
        : heightTitle(height)
}

/** "Hab block" or "Size 2", for a type or for a piece on the map */
export function titleOf(named: Named): string {
    return named.name ?? autoName(named)
}

/** The same partway through a sentence: "Hab block" or "size 2" */
export function titleInText(named: Named): string {
    return named.name ?? autoName(named).toLowerCase()
}

/** "EZ, Extraction Zone", or just the name when there's no abbreviation */
export function zoneTitle(zone: ZoneKey): string {
    const { label, name } = zoneLook(zone)
    return label === name ? name : `${label}, ${name}`
}

export function thingTitle(thing: Thing): string {
    return thing.layer === 'object'
        ? titleOf(thing.object)
        : zoneTitle(thing.zone)
}

export function thingInText(thing: Thing): string {
    return thing.layer === 'object'
        ? titleInText(thing.object)
        : zoneLook(thing.zone).label
}

/** How the menu names one tile: "Just this tile of Height 2", or "...of EZ" */
export function justThisTile(thing: Thing): string {
    const whole =
        thing.layer === 'object' ? thingTitle(thing) : thingInText(thing)
    return `just this tile of ${whole}`
}

/** A footprint's size: "1 hex", "7 hexes", or "9 squares" */
export function footprintLabel(kind: GridKind, footprint: Footprint): string {
    return countOfKind(kind, footprintShape(kind, footprint).cells.size)
}

/** "1 hex" or "4 squares" */
export function countOfKind(kind: GridKind, count: number): string {
    const many = kind === 'hex' ? 'hexes' : 'squares'
    return `${count} ${count === 1 ? kind : many}`
}

/** "1 tile" or "5 tiles" */
export function tileCount(count: number): string {
    return `${count} ${count === 1 ? 'tile' : 'tiles'}`
}

/** "1 zone" or "3 zones" */
export function counted(count: number, one: string): string {
    return `${count} ${count === 1 ? one : `${one}s`}`
}

/** "3 objects", or "2 objects and 1 zone" */
function countThings(objects: number, zones: number): string {
    return [
        ...(objects > 0 ? [counted(objects, 'object')] : []),
        ...(zones > 0 ? [counted(zones, 'zone')] : []),
    ].join(' and ')
}

/** What a selection of several things is called: "3 objects", or "5 tiles" if only parts of some are */
export function severalInText(selected: readonly Selected[]): string {
    const zones = selected.filter(({ thing }) => thing.layer === 'zone').length
    return selected.every(({ isWhole }) => isWhole)
        ? countThings(selected.length - zones, zones)
        : tileCount(selected.reduce((sum, { cells }) => sum + cells.size, 0))
}

/** A selection partway through a sentence: "Hab block", "2 tiles of EZ", or "3 objects" */
export function selectionInText(selected: readonly Selected[]): string {
    const [first] = selected
    if (selected.length !== 1) return severalInText(selected)
    const part = first.isWhole ? '' : `${tileCount(first.cells.size)} of `
    return `${part}${thingInText(first.thing)}`
}

/** What the brush bar calls a selection: "Hab block", "Extraction Zone", "2 tiles of EZ", or "3 objects" */
export function selectionTitle(selected: readonly Selected[]): string {
    const [first] = selected
    if (selected.length !== 1 || !first.isWhole)
        return selectionInText(selected)
    const { thing } = first
    return thing.layer === 'object'
        ? titleOf(thing.object)
        : zoneLook(thing.zone).name
}

/** "2 objects and 1 zone will lose tiles." */
export function losingTiles(objects: number, zones: number): string {
    return `${countThings(objects, zones)} will lose tiles.`
}

/** What turning an object would do to the map besides turning it */
export function rotationNotes(
    { kind, object }: Pick<Rotation, 'kind' | 'object'>,
    { tiles, dropped, replaced, replacedObjects, landed }: Turned,
): { replaces: string | null; loses: string | null } {
    const [first] = replacedObjects
    const from =
        replacedObjects.length === 1
            ? titleInText(first)
            : counted(replacedObjects.length, 'object')
    return {
        replaces:
            replaced.size > 0
                ? `Replaces ${tileCount(replaced.size)} of ${from}.`
                : null,
        loses:
            dropped.length > 0
                ? `${countOfKind(kind, dropped.length)} ${
                      dropped.length === 1 ? 'is' : 'are'
                  } off the map. Applying removes ${
                      dropped.length === 1 ? 'it' : 'them'
                  }, leaving ${whatsLeft()}.`
                : null,
    }

    function whatsLeft(): string {
        const name = object.name ?? 'object'
        if (landed.length > 1) return `${landed.length} pieces of ${name}`
        const { size } = tiles
        // Eight, eleven, eighteen, and the eighties
        const article = /^(8|11$|18$)/.test(String(size)) ? 'an' : 'a'
        return `${article} ${size}-${kind} ${name}`
    }
}

/** "Undid stamp" */
export function historyMessage(
    verb: 'Undid' | 'Redid',
    kind: StepKind,
): string {
    return `${verb} ${kind}`
}

/**
 * A column or row as it's shown to people, who count from 1. Everywhere else, in saved maps too, the
 * first is 0. The half hexes past the left edge come out as column 0
 */
export function tileNumber(index: number): number {
    return index + 1
}

/** What a screen reader says for a tile: "13, 8, empty" or "13, 8, Hab block, height 2, EZ" */
export function describeTile(
    cell: Cell,
    objects: readonly MapObject[],
    areas: readonly ZoneArea[],
): string {
    const id = cellId(cell)
    const object = objects.find(({ cells }) => cells.has(id))
    const contents = [
        ...(object ? [titleInText(object)] : []),
        // Without a name, that already says it
        ...(object?.name ? [heightTitle(object.height).toLowerCase()] : []),
        ...areas
            .filter(({ cells }) => cells.has(id))
            .map(({ zone }) => zoneLook(zone).label),
    ]
    const summary = contents.length > 0 ? contents.join(', ') : 'empty'
    return `${tileNumber(cell.col)}, ${tileNumber(cell.row)}, ${summary}`
}
