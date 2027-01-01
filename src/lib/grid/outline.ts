import { cellId, parseCellId } from './cells'
import type { Cell, CellId, Edge, Grid, LatticePoint } from './types'

/** An edge on the outside of a group of tiles, and the tile in the group it belongs to */
export type OutlineEdge = Edge & { inside: Cell }

/** Connected edges, corner to corner. A closed one doesn't repeat its first point. */
export type EdgeChain = { points: LatticePoint[]; closed: boolean }

/** The edges around a group of tiles, leaving out those between two of its own tiles */
export function outlineEdges(
    grid: Grid,
    cells: ReadonlySet<CellId>,
): OutlineEdge[] {
    return [...cells].flatMap((id) => {
        const inside = parseCellId(id)
        return grid
            .edges(inside)
            .filter(({ outside }) => !outside || !cells.has(cellId(outside)))
            .map((edge) => ({ ...edge, inside }))
    })
}

function pointKey({ x, y }: LatticePoint): string {
    return `${x},${y}`
}

/**
 * Joins outline edges end to end. A full outline gives closed loops, with a separate loop for
 * each hole. Part of an outline (such as only its dashed edges) can give open chains too.
 */
export function chainEdges(edges: readonly OutlineEdge[]): EdgeChain[] {
    const unused = new Set(edges)
    const byStart = new Map<string, OutlineEdge[]>()
    for (const edge of edges) {
        const key = pointKey(edge.from)
        byStart.set(key, [...(byStart.get(key) ?? []), edge])
    }

    function nextEdge({ to, inside }: OutlineEdge): OutlineEdge | undefined {
        const options = (byStart.get(pointKey(to)) ?? []).filter((edge) =>
            unused.has(edge),
        )
        // Where two squares touch only at a corner, stay on the same square, so that each keeps
        // its own loop
        return (
            options.find((edge) => cellId(edge.inside) === cellId(inside)) ??
            options[0]
        )
    }

    // Open chains have to start at their first edge, so begin with edges nothing leads into
    const ends = new Set(edges.map(({ to }) => pointKey(to)))
    const isChainStart = (edge: OutlineEdge): boolean =>
        !ends.has(pointKey(edge.from))
    const starts = [
        ...edges.filter(isChainStart),
        ...edges.filter((edge) => !isChainStart(edge)),
    ]

    const chains: EdgeChain[] = []
    for (const start of starts) {
        if (!unused.has(start)) continue
        const points = [start.from]
        let last = start
        for (
            let edge: OutlineEdge | undefined = start;
            edge;
            edge = nextEdge(edge)
        ) {
            unused.delete(edge)
            points.push(edge.to)
            last = edge
        }
        const closed = pointKey(last.to) === pointKey(start.from)
        if (closed) points.pop()
        chains.push({ points, closed })
    }
    return chains
}

function pathPoint(grid: Grid, point: LatticePoint, tileSize: number): string {
    const { x, y } = grid.toPixels(point, tileSize)
    // Three decimals is far finer than a pixel, and Number drops trailing zeros
    return `${Number(x.toFixed(3))} ${Number(y.toFixed(3))}`
}

/** An SVG path through some outline edges */
export function edgesPath(
    grid: Grid,
    edges: readonly OutlineEdge[],
    tileSize: number,
): string {
    return chainEdges(edges)
        .map(({ points, closed }) => {
            const path = points
                .map((point) => pathPoint(grid, point, tileSize))
                .join('L')
            return `M${path}${closed ? 'Z' : ''}`
        })
        .join('')
}

/** One SVG path around a group of tiles. Fill it with `fill-rule="evenodd"` so holes stay empty. */
export function outlinePath(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    tileSize: number,
): string {
    return edgesPath(grid, outlineEdges(grid, cells), tileSize)
}

/** A tile's corners, moved toward the middle of its visible part */
export function insetCorners(
    grid: Grid,
    cell: Cell,
    scale: number,
): LatticePoint[] {
    const middle = grid.labelPoint(cell)
    return grid.corners(cell).map(({ x, y }) => ({
        x: middle.x + (x - middle.x) * scale,
        y: middle.y + (y - middle.y) * scale,
    }))
}

/** An SVG path with each tile on its own, shrunk toward the middle of its visible part */
export function insetTilesPath(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    tileSize: number,
    scale: number,
): string {
    return [...cells]
        .map((id) => {
            const points = insetCorners(grid, parseCellId(id), scale).map(
                (point) => pathPoint(grid, point, tileSize),
            )
            return `M${points.join('L')}Z`
        })
        .join('')
}

/** Every edge on the map once, even where two tiles share it */
export function gridEdges(grid: Grid): Edge[] {
    const edges = grid.cells.flatMap(grid.edges)
    return [...new Map(edges.map((edge) => [edge.id, edge])).values()]
}

/**
 * One SVG path for all the grid lines. A map with half tiles has none down its left and right sides,
 * where they'd be the cut through those tiles. Otherwise those lines are the tiles' own sides
 */
export function gridLinesPath(grid: Grid, tileSize: number): string {
    const cutsTiles = grid.cells.some(grid.isHalf)
    return gridEdges(grid)
        .filter(
            ({ from, to, outside }) => !cutsTiles || outside || from.x !== to.x,
        )
        .map(
            ({ from, to }) =>
                `M${pathPoint(grid, from, tileSize)}L${pathPoint(grid, to, tileSize)}`,
        )
        .join('')
}
