import { cellId, readingOrder } from '@/lib/grid/cells'
import type { Cell, CellId, Grid } from '@/lib/grid/types'
import { labelCells, numberCell, type MapObject, type ZoneArea } from './derive'
import { TEXT_OUTLINE } from './layer-styles'
import { heightLabel } from './map-text'
import { MAP_BACKGROUND, numberColor, solidColor } from './palette'
import { PlacedText, type TextBox } from './placed-text'
import { zoneDrawingOrder, zoneLook } from './zones'

/** One piece of text on the map. Sizes and positions are fractions of a tile, or map pixels */
export type MapLabel = {
    key: string
    kind: 'number' | 'name' | 'zone'
    text: string
    /** The middle of the text, in map pixels */
    x: number
    y: number
    /** Font size in map pixels */
    size: number
    color: string
}

/** How wide some text is, in map pixels, as drawn on the map */
export type MeasureLabel = (
    label: Pick<MapLabel, 'kind' | 'text' | 'size'>,
) => number

// Shares of a tile's size
// The largest that leaves a "10" the usual room on both sides in a half hex
const NUMBER_SIZE = 0.41
const ZONE_SIZE = 0.3
// An object's name goes just under its number, or in the number's place when labels are off
const NAME = { size: 0.2, y: 0.28 }
const NAME_COLOR = '#ffffff'
// How tall text can be, as a share of its font size. Names and zone labels have an outline, and
// letters that go below the line
const NUMBER_HEIGHT = 0.8
const TEXT_HEIGHT = 1.05
// A zone label that has no room gets smaller, down to the last of these
const SCALES = [1, 0.9, 0.8, 0.7]

// Room left between a label and the edge of the map
const EDGE_GAP = 0.04

/** Slides a label in from the map's left or right edge, and shrinks it only if it can't fit */
export function fitLabel(
    { x, size }: { x: number; size: number },
    width: number,
    mapWidth: number,
    gap: number,
): { x: number; size: number } {
    const room = mapWidth - 2 * gap
    if (width >= room) return { x: mapWidth / 2, size: (size * room) / width }
    const furthest = mapWidth - gap - width / 2
    return { x: Math.min(furthest, Math.max(gap + width / 2, x)), size }
}

/** Which text to show. Labels are the heights and the zone names */
export type ShownText = { labels: boolean; objectNames: boolean }

/** How wide a tile is, as a share of its size: 1, or half of that for a half hex */
function tileWidth(grid: Grid, cell: Cell): number {
    const xs = grid.corners(cell).map(({ x }) => x)
    // In lattice units, where a tile is 2 wide
    return (Math.max(...xs) - Math.min(...xs)) / 2
}

/** Text on one tile, with its size and distance below the middle as shares of the tile's size */
type Line = Pick<MapLabel, 'kind' | 'text' | 'size' | 'color'> & {
    cell: Cell
    offset: number
}

function objectLines(
    grid: Grid,
    object: MapObject,
    zoneColors: ReadonlyMap<CellId, readonly string[]>,
    background: string,
    { labels, objectNames }: ShownText,
): Line[] {
    const { height, color, name } = object
    const cell = numberCell(grid, object)
    const lines: Line[] = []
    if (labels) {
        lines.push({
            kind: 'number',
            text: heightLabel(height),
            size: NUMBER_SIZE,
            color: numberColor(color, zoneColors.get(cellId(cell)), background),
            cell,
            offset: 0,
        })
    }
    if (objectNames && name) {
        lines.push({
            kind: 'name',
            text: name,
            size: NAME.size,
            color: NAME_COLOR,
            cell,
            offset: labels ? NAME.y : 0,
        })
    }
    return lines
}

/** The zones over each of these tiles, lowest first. Areas come in drawing order */
function zoneColorsAt(
    areas: readonly ZoneArea[],
    tiles: ReadonlySet<CellId>,
): Map<CellId, string[]> {
    const colors = new Map<CellId, string[]>()
    for (const { zone, cells } of areas) {
        const { color } = zoneLook(zone)
        for (const id of cells) {
            if (!tiles.has(id)) continue
            colors.set(id, [...(colors.get(id) ?? []), color])
        }
    }
    return colors
}

/**
 * Where a zone's label can go in a tile, from its middle: right there, or beside a number that's there,
 * just above or below it, and then past a full-size label too. The rows of tiles are far enough apart
 * that just above a number never reaches the number or name in the row before
 */
function offsetsFor(size: number): { middle: number[]; beside: number[] } {
    const pastNumber = (NUMBER_SIZE * NUMBER_HEIGHT + size * TEXT_HEIGHT) / 2
    const pastLabel = pastNumber + ZONE_SIZE * TEXT_HEIGHT
    return {
        middle: [0],
        beside: [-pastNumber, pastNumber, -pastLabel, pastLabel],
    }
}

/** Measures each text once, since its width is a fixed share of its size */
function remembered(measure: MeasureLabel): MeasureLabel {
    const shares = new Map<string, number>()
    return ({ kind, text, size }) => {
        const key = `${kind} ${text}`
        const share = shares.get(key) ?? measure({ kind, text, size }) / size
        shares.set(key, share)
        return share * size
    }
}

type Placed = { label: MapLabel; box: TextBox }

/**
 * All the text on the map, placed so none is cut off by its edge. Numbers and names always go in the
 * object's best tile. Zone labels go where they cover no other text: in the zone's best tile, or else
 * the nearest one with room, and smaller if none has. It depends on nothing but what's on the map
 */
export function mapLabels(
    grid: Grid,
    {
        objects,
        areas,
        background = MAP_BACKGROUND,
    }: {
        objects: readonly MapObject[]
        areas: readonly ZoneArea[]
        /** The map's own color, which shows through some objects */
        background?: string
    },
    tileSize: number,
    measure: MeasureLabel,
    shown: ShownText,
): MapLabel[] {
    const map = grid.pixelSize(tileSize)
    const widthOf = remembered(measure)

    function place(line: Line, key: string): Placed {
        const { cell, offset, ...text } = line
        const middle = grid.toPixels(grid.labelPoint(cell), tileSize)
        const full = { ...text, size: line.size * tileSize }
        if (line.kind === 'number') {
            // Only something like "−99" in a half hex is wider than its tile
            const tile = tileWidth(grid, cell) * tileSize
            const width = widthOf(full)
            if (width > tile)
                full.size *= (tile - 2 * EDGE_GAP * tileSize) / width
        }
        const fitted = fitLabel(
            { x: middle.x, size: full.size },
            widthOf(full),
            map.width,
            EDGE_GAP * tileSize,
        )
        const label = {
            ...full,
            ...fitted,
            key,
            y: middle.y + offset * tileSize,
        }
        const isNumber = line.kind === 'number'
        const outline = isNumber ? 0 : TEXT_OUTLINE * label.size
        const across = (widthOf(label) + outline) / 2
        const down = ((isNumber ? NUMBER_HEIGHT : TEXT_HEIGHT) * label.size) / 2
        const box = {
            left: label.x - across,
            right: label.x + across,
            top: label.y - down,
            bottom: label.y + down,
        }
        return { label, box }
    }

    const zoneColors = zoneColorsAt(
        areas,
        new Set(objects.map((object) => cellId(numberCell(grid, object)))),
    )
    const objectText = new PlacedText(tileSize)
    const allText = new PlacedText(tileSize)
    const ofObjects = objects.flatMap((object) =>
        objectLines(grid, object, zoneColors, background, shown).map((line) => {
            const { label, box } = place(
                line,
                `${cellId(line.cell)} ${line.kind}`,
            )
            objectText.add(box)
            allText.add(box)
            return label
        }),
    )

    /** The places a zone's label can go at one size, best first */
    function* spotsFor(
        { zone, cells }: ZoneArea,
        scale: number,
        offsets: readonly number[],
    ): Generator<Placed> {
        const { label, color } = zoneLook(zone)
        const solid = solidColor(color)
        const tiles = labelCells(grid, cells)
        const text = label.toUpperCase()
        const size = ZONE_SIZE * scale
        const key = `${zone} ${cellId(tiles[0])}`
        for (const cell of tiles) {
            for (const offset of offsets) {
                const spot = place(
                    { kind: 'zone', text, size, color: solid, cell, offset },
                    key,
                )
                const { top, bottom } = spot.box
                if (top >= 0 && bottom <= map.height) yield spot
            }
        }
    }

    function placeZoneLabel(area: ZoneArea): Placed | null {
        // The middle of a tile looks best, so it's tried at every size before the other spots
        for (const pick of ['middle', 'beside'] as const) {
            for (const scale of SCALES) {
                const offsets = offsetsFor(ZONE_SIZE * scale)[pick]
                for (const spot of spotsFor(area, scale, offsets)) {
                    if (allText.isFree(spot.box)) return spot
                }
            }
        }
        // Nowhere is free, so it covers as little as it can of other zone labels. Just above a number is
        // always clear of every object's text, so there's always such a spot
        const smallest = SCALES[SCALES.length - 1]
        const { middle, beside } = offsetsFor(ZONE_SIZE * smallest)
        const offsets = [...middle, ...beside]
        let best: { spot: Placed; covered: number } | null = null
        for (const spot of spotsFor(area, smallest, offsets)) {
            if (!objectText.isFree(spot.box)) continue
            const covered = allText.covered(spot.box)
            if (!best || covered < best.covered) best = { spot, covered }
        }
        return best && best.spot
    }

    // Smallest zones first, since they have the fewest tiles to choose from. Ties never depend on the
    // order things were painted in
    const inOrder = areas.toSorted(
        (a, b) =>
            a.cells.size - b.cells.size ||
            zoneDrawingOrder(a.zone, b.zone) ||
            readingOrder(
                labelCells(grid, a.cells)[0],
                labelCells(grid, b.cells)[0],
            ),
    )
    const ofZones = (shown.labels ? inOrder : []).flatMap((area) => {
        const placed = placeZoneLabel(area)
        if (!placed) return []
        allText.add(placed.box)
        return placed.label
    })
    return [...ofObjects, ...ofZones]
}
