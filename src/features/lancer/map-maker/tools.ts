import { cellId, parseCellId } from '@/lib/grid/cells'
import type {
    CellId,
    FootprintSize,
    Grid,
    LatticePoint,
} from '@/lib/grid/types'
import {
    ANCHOR,
    ANCHOR_ID,
    canTurn,
    reachOf,
    roomFor,
    shapeFrom,
    turnAngle,
    turnedShape,
} from './custom-shapes'
import {
    type CustomShape,
    type GridKind,
    type LegendType,
    type MapContent,
    type MapDoc,
    type TileFill,
} from './map-state'
import { replacedTiles, type PlaceOptions } from './objects'
import { cleanColor } from './palette'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    isBuiltInZone,
    type ZoneKey,
} from './zones'

// What each tool does to which tiles. Nothing here changes the map.

// The largest of the usual sizes reaches 3 tiles, and a ghost's text can stick out past that
const USUAL_REACH = 5

export type Tool = 'stamp' | 'draw' | 'select' | 'erase'

export const ERASER_SIZES = [1, 2, 3] as const
export type EraserSize = (typeof ERASER_SIZES)[number]

/** What was picked in the legend or zones. Only the ID, so edits to a type show up at once */
export type BrushChoice =
    { layer: 'object'; id: string } | { layer: 'zone'; zone: ZoneKey }

/** What the tools paint with, which also decides the layer they work on */
export type Brush =
    { layer: 'object'; type: LegendType } | { layer: 'zone'; zone: ZoneKey }

/** Finds what was picked, or the first type if it's gone or nothing has been picked yet */
export function findBrush(
    { legend, customZoneTypes }: MapDoc,
    choice: BrushChoice | null,
): Brush {
    if (choice?.layer === 'zone') {
        const { zone } = choice
        const exists =
            isBuiltInZone(zone) ||
            customZoneTypes.some((type) => customZoneKey(type) === zone)
        if (exists) return choice
    }
    const type =
        legend.find(
            ({ id }) => choice?.layer === 'object' && id === choice.id,
        ) ?? legend.at(0)
    // A saved map can have an empty legend
    return type
        ? { layer: 'object', type }
        : { layer: 'zone', zone: BUILT_IN_ZONE_IDS[0] }
}

/** What a stamp covers: one of the usual sizes, or tiles around the anchor of a custom shape */
export type Footprint =
    | FootprintSize
    | { size: FootprintSize; isFlipped: true }
    | Pick<CustomShape, 'cells'>

type TypeShape = Pick<LegendType, 'footprint' | 'shape' | 'rotation'>

/** How many steps a type's footprint is turned. An angle from the other kind of map may not be one here */
export function typeTurns(
    kind: GridKind,
    { rotation = 0 }: Pick<LegendType, 'rotation'>,
): number {
    const turns = rotation / turnAngle(kind)
    return Number.isInteger(turns) ? turns : 0
}

/** A type's own shape, if it has one for this kind of map */
export function customShapeFor(
    kind: GridKind,
    { shape }: Pick<LegendType, 'shape'>,
): CustomShape | undefined {
    return shape?.kind === kind ? shape : undefined
}

/** A type's footprint. One with a shape for the other kind of map has nothing to go by, so it's one tile */
export function typeFootprint(kind: GridKind, type: TypeShape): Footprint {
    const turns = typeTurns(kind, type)
    if (type.footprint === 'custom') {
        const shape = customShapeFor(kind, type)
        return shape ? turnedShape(shape, turns) : 1
    }
    const size = type.footprint
    // Any that can turn at all only has two ways to look
    const isFlipped = turns % 2 === 1 && canTurn(shapeOf(kind, size))
    return isFlipped ? { size, isFlipped } : size
}

/** Which of the usual sizes a type's footprint is, or null for a shape of its own */
export function pickedSize(
    kind: GridKind,
    type: TypeShape,
): FootprintSize | null {
    if (type.footprint !== 'custom') return type.footprint
    return customShapeFor(kind, type) ? null : 1
}

/** Whether turning a type's footprint changes anything */
export function canTurnType(kind: GridKind, type: TypeShape): boolean {
    return canTurn(ownShape(kind, type))
}

/** What the shape editor starts with: the type's own shape, or else its footprint */
export function editableShape(kind: GridKind, type: TypeShape): CustomShape {
    const isWaiting = type.footprint !== 'custom'
    return (isWaiting && customShapeFor(kind, type)) || ownShape(kind, type)
}

/** What a type's footprint covers, as a shape of its own */
export function ownShape(kind: GridKind, type: TypeShape): CustomShape {
    return shapeOf(kind, typeFootprint(kind, type))
}

function shapeOf(kind: GridKind, footprint: Footprint): CustomShape {
    const { grid, center } = roomFor(kind, USUAL_REACH)
    return shapeFrom(
        kind,
        footprintAt(grid, grid.center(center), footprint),
        center,
    )
}

/** The footprint picked in the Selected panel, for Stamp and Draw */
export function brushFootprint(
    { grid, zoneStampSizes, customZoneTypes }: MapDoc,
    brush: Brush,
): Footprint {
    if (brush.layer === 'object') return typeFootprint(grid.kind, brush.type)
    return zoneFootprint({ zoneStampSizes, customZoneTypes }, brush.zone)
}

/** A zone's footprint for Stamp and Draw, which is always one of the usual sizes */
export function zoneFootprint(
    {
        zoneStampSizes,
        customZoneTypes,
    }: Pick<MapDoc, 'zoneStampSizes' | 'customZoneTypes'>,
    zone: ZoneKey,
): FootprintSize {
    const size = isBuiltInZone(zone)
        ? zoneStampSizes[zone]
        : customZoneTypes.find((type) => customZoneKey(type) === zone)
              ?.stampSize
    return size ?? 1
}

/** The tiles of a stamp or eraser at a point, or none off the map */
export function footprintAt(
    grid: Grid,
    point: LatticePoint,
    footprint: Footprint,
): CellId[] {
    if (typeof footprint === 'number')
        return grid.footprint(footprint, point).map(cellId)
    if ('size' in footprint)
        return grid.footprint(footprint.size, point, true).map(cellId)
    const at = grid.cellAt(point)
    if (!at) return []
    return footprint.cells
        .map((id) => grid.carry(parseCellId(id), ANCHOR, at))
        .filter(grid.has)
        .map(cellId)
}

function isCustom(
    footprint: Footprint,
): footprint is Pick<CustomShape, 'cells'> {
    return typeof footprint === 'object' && 'cells' in footprint
}

/** The tile of a stamp that its number goes on, or undefined to work out the best one */
export function stampAnchor(
    grid: Grid,
    point: LatticePoint,
    footprint: Footprint,
): CellId | undefined {
    const at = grid.cellAt(point)
    const hasAnchor = isCustom(footprint) && footprint.cells.includes(ANCHOR_ID)
    return at && hasAnchor ? cellId(at) : undefined
}

/** A footprint on its own, with room for all of it, and the point it's centered on */
export type FootprintShape = {
    grid: Grid
    cells: ReadonlySet<CellId>
    /** The middle of the whole shape, or a custom shape's anchor. The mouse holds it by this */
    middle: LatticePoint
    /** The middle of the tile it was placed on, which the keyboard holds it by */
    tileCenter: LatticePoint
    /** The tile its number goes on. Left out to work out the best one */
    anchor?: CellId
}

export function footprintShape(
    kind: GridKind,
    footprint: Footprint,
): FootprintShape {
    const reach = isCustom(footprint)
        ? Math.max(USUAL_REACH, reachOf(kind, footprint.cells))
        : USUAL_REACH
    const { grid, center } = roomFor(kind, reach)
    const tileCenter = grid.center(center)
    const ids = footprintAt(grid, tileCenter, footprint)
    if (isCustom(footprint)) {
        return {
            grid,
            cells: new Set(ids),
            middle: tileCenter,
            tileCenter,
            anchor: stampAnchor(grid, tileCenter, footprint),
        }
    }
    const centers = ids.map(parseCellId).map(grid.center)
    const mean = (values: number[]): number =>
        values.reduce((sum, value) => sum + value, 0) / values.length
    return {
        grid,
        cells: new Set(ids),
        middle: {
            x: mean(centers.map(({ x }) => x)),
            y: mean(centers.map(({ y }) => y)),
        },
        tileCenter,
    }
}

function between(
    from: LatticePoint,
    to: LatticePoint,
    share: number,
): LatticePoint {
    return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
    }
}

/** The last point still on the map, going from a point on it to one off it */
function lastPointOnMap(
    grid: Grid,
    inside: LatticePoint,
    outside: LatticePoint,
): LatticePoint {
    let on = 0
    let off = 1
    // Each round halves the gap, so this gets far closer than a pixel
    for (let i = 0; i < 20; i++) {
        const middle = (on + off) / 2
        if (grid.cellAt(between(inside, outside, middle))) on = middle
        else off = middle
    }
    return between(inside, outside, on)
}

/**
 * Every tile a brush of one tile passes over between two pointer positions, with no gaps, however
 * fast it moved. Either end can be off the map
 */
export function strokeCells(
    grid: Grid,
    from: LatticePoint,
    to: LatticePoint,
): CellId[] {
    const startsOn = grid.cellAt(from) !== null
    const endsOn = grid.cellAt(to) !== null
    if (!startsOn && !endsOn) return []
    const start = grid.cellAt(startsOn ? from : lastPointOnMap(grid, to, from))
    const end = grid.cellAt(endsOn ? to : lastPointOnMap(grid, from, to))
    return start && end ? grid.line(start, end).map(cellId) : []
}

// In lattice units, where a tile is 2 wide
const SAMPLE_GAP = 0.5

/** Like strokeCells, for Draw and Erase with any footprint, which lands where a stamp would */
export function sweptCells(
    grid: Grid,
    from: LatticePoint,
    to: LatticePoint,
    footprint: Footprint,
): CellId[] {
    if (footprint === 1) return strokeCells(grid, from, to)
    const distance = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
    const samples = Math.ceil(distance / SAMPLE_GAP)
    const cells = Array.from({ length: samples + 1 }, (_, i) =>
        footprintAt(
            grid,
            between(from, to, samples === 0 ? 0 : i / samples),
            footprint,
        ),
    )
    return [...new Set(cells.flat())]
}

/** True if painting here would take tiles from an object that it doesn't become part of */
export function wouldReplace(
    tiles: MapContent['tiles'],
    cells: readonly CellId[],
    { color, height }: Pick<TileFill, 'color' | 'height'>,
    options: PlaceOptions,
): boolean {
    const placed = { color: cleanColor(color), height }
    const fills = new Map(cells.map((id) => [id, placed]))
    return replacedTiles(tiles, fills, options).length > 0
}

/** Which of these tiles the eraser would clear: any with something on them, or only the brush's zone */
export function erasable(
    { tiles, zones }: MapContent,
    brush: Brush,
    cells: Iterable<CellId>,
): CellId[] {
    const layers =
        brush.layer === 'zone'
            ? [zones.get(brush.zone)]
            : [tiles, ...zones.values()]
    return [...cells].filter((id) => layers.some((layer) => layer?.has(id)))
}
