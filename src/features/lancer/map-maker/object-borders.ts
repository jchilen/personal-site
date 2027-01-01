import { chainEdges, outlineEdges, type EdgeChain } from '@/lib/grid/outline'
import type { CellId, Grid, PixelPoint } from '@/lib/grid/types'
import type { MapObject } from './derive'
import type { Border, BorderThickness } from './map-state'
import { contrastBetween, mixColors, solidColor } from './palette'

/** How wide a border's line is, as a share of a tile's width */
const LINE_WIDTHS: Record<BorderThickness, number> = {
    S: 0.06,
    M: 0.1,
    L: 0.15,
}
// Each of a double border's two lines, and the gap between them, as a share of a single line. Any wider
// in L, and the inner line would run into itself where only one side joins two hexes
const DOUBLE_LINE = 0.55
const DOUBLE_GAP = 0.5

// About how many dashes fit across a tile's width. Each side has a whole number of them
const DASHES_PER_TILE = 3.3
const DASH_SHARE = 0.6

/** One closed line, and how wide to draw it */
export type BorderLine = {
    path: string
    width: number
    dash?: { on: number; off: number; offset: number }
}

/** A border in its own color, or without one, a darker shade of its object's */
export function borderColor(
    border: Border,
    { color }: Pick<MapObject, 'color'>,
): string {
    return border.color ?? shadeOf(color)
}

const SHADE = 0.5
// Below this, a border and its object look like one color
const VISIBLE_CONTRAST = 1.5

function shadeOf(color: string): string {
    const solid = solidColor(color)
    const darker = mixColors(solid, '#000000', SHADE)
    // Nothing is much darker than a nearly black object
    return contrastBetween(solid, darker) >= VISIBLE_CONTRAST
        ? darker
        : mixColors(solid, '#ffffff', SHADE)
}

/** The way from one point to the next, one pixel long */
function direction(from: PixelPoint, to: PixelPoint): PixelPoint {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

/** A loop around some tiles, moved into them by some pixels all the way around */
function insetLoop(loop: readonly PixelPoint[], by: number): PixelPoint[] {
    return loop.map((point, i) => {
        const before = direction(loop.at(i - 1) ?? point, point)
        const after = direction(point, loop[(i + 1) % loop.length])
        // The tiles are always on the right, going along the loop. Where its two sides meet, this is how
        // far the corner goes for both of them to move by the same amount
        const reach = by / (1 + before.x * after.x + before.y * after.y)
        return {
            x: point.x - (before.y + after.y) * reach,
            y: point.y + (before.x + after.x) * reach,
        }
    })
}

function loopPath(loop: readonly PixelPoint[]): string {
    const short = (value: number): number => Number(value.toFixed(3))
    return `M${loop.map(({ x, y }) => `${short(x)} ${short(y)}`).join('L')}Z`
}

/** Dashes that come out even where the loop closes, with one on its first corner */
function dashes(
    loop: readonly PixelPoint[],
    sides: readonly number[],
    tileSize: number,
): BorderLine['dash'] {
    const count = sides
        .map((side) => Math.round((side / tileSize) * DASHES_PER_TILE))
        .reduce((sum, perSide) => sum + Math.max(1, perSide), 0)
    const period = sideLengths(loop).reduce((sum, side) => sum + side) / count
    const on = period * DASH_SHARE
    return { on, off: period - on, offset: on / 2 }
}

function sideLengths(loop: readonly PixelPoint[]): number[] {
    return loop.map((point, i) => {
        const next = loop[(i + 1) % loop.length]
        return Math.hypot(next.x - point.x, next.y - point.y)
    })
}

/**
 * The lines of a border just inside an object's outer edge, and around any holes in it. They never
 * reach past the edge, and never go between two of its own tiles
 */
export function borderLines(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    { style, thickness }: Pick<Border, 'style' | 'thickness'>,
    tileSize: number,
): BorderLine[] {
    const single = LINE_WIDTHS[thickness] * tileSize
    const width = style === 'double' ? single * DOUBLE_LINE : single
    // How far each line's middle is from the edge
    const insets =
        style === 'double'
            ? [width / 2, width * 1.5 + single * DOUBLE_GAP]
            : [width / 2]
    return loopsAround(grid, cells).flatMap(({ points }) => {
        const loop = points.map((point) => grid.toPixels(point, tileSize))
        return insets.map((by) => {
            const line = insetLoop(loop, by)
            return {
                path: loopPath(line),
                width,
                ...(style === 'dashed' && {
                    dash: dashes(line, sideLengths(loop), tileSize),
                }),
            }
        })
    })
}

function loopsAround(grid: Grid, cells: ReadonlySet<CellId>): EdgeChain[] {
    return chainEdges(outlineEdges(grid, cells))
}

type Bordered = Pick<MapObject, 'border' | 'color'>

/** True if their borders look the same, even if only one of them has its color picked */
export function sameBorderLook(a: Bordered, b: Bordered): boolean {
    if (!a.border || !b.border) return a.border === b.border
    return (
        a.border.style === b.border.style &&
        a.border.thickness === b.border.thickness &&
        borderColor(a.border, a) === borderColor(b.border, b)
    )
}
