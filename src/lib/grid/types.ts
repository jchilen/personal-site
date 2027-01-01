/** A tile, 0-based, with (0, 0) the top-left full tile */
export type Cell = { col: number; row: number }

/** A cell as a string, like "12,7", for Map and Set keys */
export type CellId = `${number},${number}`

/**
 * A point in lattice units, where every tile center and corner is a whole number. Corners shared
 * by neighboring tiles are then exactly equal, with no rounding errors. Convert to pixels only
 * when drawing.
 */
export type LatticePoint = { x: number; y: number }

export type PixelPoint = { x: number; y: number }

export type Size = { width: number; height: number }

/** An edge's two corner points, sorted, so the tiles on either side give the same ID */
export type EdgeId = string

/** One side of a tile, running clockwise around it */
export type Edge = {
    id: EdgeId
    from: LatticePoint
    to: LatticePoint
    /** The tile across this edge, or null at the edge of the map */
    outside: Cell | null
}

export const FOOTPRINT_SIZES = [1, 2, 3, 4, 5] as const
export type FootprintSize = (typeof FOOTPRINT_SIZES)[number]

export type ShiftDirection = 'left' | 'right'

/** Rows and columns to add on each side. Negative numbers remove them. */
export type ResizeChange = {
    top: number
    right: number
    bottom: number
    left: number
    /** Which way the contents move half a tile. Required when `needsShift(top)` is true. */
    shift?: ShiftDirection
}

/** Where the old map sits on a resized one, before any half-tile shift */
export type UnshiftedResize = {
    /** How far the contents move, in lattice units */
    offset: LatticePoint
    /** True if a tile stays on the map. Without a shift, that's every tile `move` keeps */
    keeps: (cell: Cell) => boolean
}

export type ResizedGrid = {
    grid: Grid
    /** How far the contents move, in lattice units */
    offset: LatticePoint
    /** Where a tile's contents end up, or null if they fall off the new map */
    move: (cell: Cell) => Cell | null
}

/**
 * Everything the editor needs to know about a grid. Hex and square grids each supply their own
 * math, so code that uses a Grid never has to check which kind it has.
 */
export type Grid = {
    kind: 'hex' | 'square'
    cols: number
    rows: number
    /** Every tile, row by row, including half tiles at the edges */
    cells: readonly Cell[]
    /** The map's size in lattice units */
    size: Size
    /** The exact center of the map's rectangle, which isn't always a tile's center, corner, or edge */
    middle: LatticePoint

    has: (cell: Cell) => boolean
    /** True for a tile cut in half by the edge of the map */
    isHalf: (cell: Cell) => boolean

    center: (cell: Cell) => LatticePoint
    /** Clockwise. A half tile gives the corners of its visible half. */
    corners: (cell: Cell) => LatticePoint[]
    /** Clockwise. A half tile's cut side counts as an edge. */
    edges: (cell: Cell) => Edge[]
    /** Where text goes: the center, or the middle of the visible part for a half tile */
    labelPoint: (cell: Cell) => LatticePoint

    /** Tiles that share an edge */
    neighbors: (cell: Cell) => Cell[]
    /** Tiles that share an edge or a corner, which is what Lancer calls adjacent */
    adjacent: (cell: Cell) => Cell[]

    /** The tile under a point, or null if there isn't one */
    cellAt: (point: LatticePoint) => Cell | null
    /** The nearest tile center, corner, or edge midpoint, or the map's middle. Some end in .5. */
    snapPoint: (point: LatticePoint) => LatticePoint
    /** The tiles from one tile to another, both included, with no gaps */
    line: (from: Cell, to: Cell) => Cell[]
    /**
     * The tiles a stamp or eraser covers at this point, leaving out any that are off the map. Only the
     * three hexes of size 2 look any different upside down
     */
    footprint: (
        size: FootprintSize,
        point: LatticePoint,
        isFlipped?: boolean,
    ) => Cell[]

    /**
     * Where a tile goes when its group moves so that `from` lands on `to`. Every tile keeps its place in
     * the group, and it can end up off the map
     */
    carry: (cell: Cell, from: Cell, to: Cell) => Cell

    /** How many turns bring a shape all the way around: 6 of 60°, or 4 of 90° */
    turns: 6 | 4
    /** Where a tile goes when its group turns to the right around one of them. It can end up off the map */
    turn: (cell: Cell, around: Cell, turns: number) => Cell

    /** How many rings of tiles out one tile is from another. The first ring is the adjacent ones */
    distance: (a: Cell, b: Cell) => number

    /** For comparing distances only: exact for whole numbers, but not in any real unit */
    squaredDistance: (a: LatticePoint, b: LatticePoint) => number

    /** True if adding this many rows at the top (or removing them) moves the map half a tile */
    needsShift: (top: number) => boolean
    resize: (change: ResizeChange) => ResizedGrid
    /** The same without its half-tile shift, for before a direction is picked */
    unshifted: (change: ResizeChange) => UnshiftedResize

    /** `tileSize` is a hex's width, flat side to flat side, or a square's side */
    toPixels: (point: LatticePoint, tileSize: number) => PixelPoint
    toLattice: (point: PixelPoint, tileSize: number) => LatticePoint
    /** The whole map in pixels, rounded up */
    pixelSize: (tileSize: number) => Size
}
