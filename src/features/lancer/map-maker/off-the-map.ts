import { edgesPath, outlineEdges, type OutlineEdge } from '@/lib/grid/outline'
import type { Cell, CellId, Grid, LatticePoint } from '@/lib/grid/types'
import { EXPORT_TILE_SIZE } from './map-text'

/** Tiles past the map's edge, on a grid of their own that has them */
export type OffTheMap = {
    grid: Grid
    cells: ReadonlySet<CellId>
    /** From that grid's pixels to the map's */
    offset: { x: number; y: number }
    edges: readonly OutlineEdge[]
    /** The same for the tiles on both sides of an edge, whichever grid they're on */
    sideOf: (edge: OutlineEdge) => string
}

/** Lines up a grid with the map, with one tile of it over one of the map's */
export function offTheMap(
    mapGrid: Grid,
    over: Cell,
    { grid, anchor }: { grid: Grid; anchor: Cell },
    cells: ReadonlySet<CellId>,
): OffTheMap {
    const [here, there] = [mapGrid.center(over), grid.center(anchor)]
    const to = mapGrid.toPixels(here, EXPORT_TILE_SIZE)
    const from = grid.toPixels(there, EXPORT_TILE_SIZE)
    return {
        grid,
        cells,
        offset: { x: to.x - from.x, y: to.y - from.y },
        edges: outlineEdges(grid, cells),
        sideOf: (edge) =>
            mapSide(edge, { x: here.x - there.x, y: here.y - there.y }),
    }
}

const IN_PLACE: LatticePoint = { x: 0, y: 0 }

function mapSide({ from, to }: OutlineEdge, { x, y } = IN_PLACE): string {
    return [from, to]
        .map((point) => `${point.x + x},${point.y + y}`)
        .sort()
        .join(' ')
}

/**
 * Paths for the outlines of what lands, what it replaces, and what's off the map. Each side of a tile
 * is in only one of them, or the dashes of two would fill each other's gaps
 */
export function landingPaths(
    grid: Grid,
    landed: ReadonlySet<CellId>,
    replaced: ReadonlySet<CellId>,
    beyond: OffTheMap | null,
): { clear: string; replaced: string; beyond: string } {
    const replacedEdges = outlineEdges(grid, replaced)
    const replacedSides = new Set(replacedEdges.map((edge) => mapSide(edge)))
    const beyondSides = new Set(beyond?.edges.map(beyond.sideOf))
    const clear = outlineEdges(grid, landed).filter((edge) => {
        const side = mapSide(edge)
        return !replacedSides.has(side) && !beyondSides.has(side)
    })
    const path = (on: Grid, edges: readonly OutlineEdge[]): string =>
        edgesPath(on, edges, EXPORT_TILE_SIZE)
    return {
        clear: path(grid, clear),
        replaced: path(grid, replacedEdges),
        beyond: beyond
            ? path(
                  beyond.grid,
                  beyond.edges.filter(
                      (edge) => !replacedSides.has(beyond.sideOf(edge)),
                  ),
              )
            : '',
    }
}
