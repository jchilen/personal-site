import { parseCellId } from '@/lib/grid/cells'
import type { CellId, Grid } from '@/lib/grid/types'
import type { TileText } from './derive'
import { heightLabel } from './map-text'
import { numberColor } from './palette'
import { zoneLook } from './zones'

/** One piece of text on the map. Sizes and positions are fractions of a tile, or map pixels */
export type MapLabel = {
    key: string
    kind: 'number' | 'zone'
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
// A number and zone labels in one tile: the number above, and the labels below it
const SHARED_NUMBER = { size: 0.36, y: -0.2 }
const SHARED_ZONES = { size: 0.2, y: 0.25, height: 0.42 }
const LINE_HEIGHT = 1.1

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

type Line = Pick<MapLabel, 'kind' | 'text' | 'size' | 'color'> & {
    /** From the middle of the tile, as a share of its size */
    offset: number
}

function tileLines({ object, zones }: TileText): Line[] {
    const shared = zones.length + (object ? 1 : 0) > 1
    const lines: Line[] = []
    if (object) {
        lines.push({
            kind: 'number',
            text: heightLabel(object.height),
            size: shared ? SHARED_NUMBER.size : NUMBER_SIZE,
            color: numberColor(object.color),
            offset: shared ? SHARED_NUMBER.y : 0,
        })
    }
    // Several zones stack, and get smaller if there are too many for the space
    const size = shared
        ? Math.min(
              SHARED_ZONES.size,
              SHARED_ZONES.height / (zones.length * LINE_HEIGHT),
          )
        : ZONE_SIZE
    const step = size * LINE_HEIGHT
    const middle = object ? SHARED_ZONES.y : 0
    const first = middle - (step * (zones.length - 1)) / 2
    zones.forEach(({ zone }, i) => {
        const { label, color } = zoneLook(zone)
        const text = label.toUpperCase()
        lines.push({
            kind: 'zone',
            text,
            size,
            color,
            offset: first + i * step,
        })
    })
    return lines
}

/** Every number and zone label, placed so none is cut off by the edge of the map */
export function mapLabels(
    grid: Grid,
    placed: ReadonlyMap<CellId, TileText>,
    tileSize: number,
    measure: MeasureLabel,
): MapLabel[] {
    const { width: mapWidth } = grid.pixelSize(tileSize)
    return [...placed].flatMap(([id, text]) => {
        const middle = grid.toPixels(grid.labelPoint(parseCellId(id)), tileSize)
        return tileLines(text).map(({ offset, ...line }, i) => {
            const label = { ...line, size: line.size * tileSize }
            const fitted = fitLabel(
                { x: middle.x, size: label.size },
                measure(label),
                mapWidth,
                EDGE_GAP * tileSize,
            )
            return {
                ...label,
                ...fitted,
                key: `${id} ${i}`,
                y: middle.y + offset * tileSize,
            }
        })
    })
}
