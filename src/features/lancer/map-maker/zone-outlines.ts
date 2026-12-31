import { cellId } from '@/lib/grid/cells'
import {
    edgesPath,
    outlineEdges,
    outlinePath,
    type OutlineEdge,
} from '@/lib/grid/outline'
import type { Cell, Grid } from '@/lib/grid/types'
import type { MapContent } from './map-state'
import { opacityOf, solidColor } from './palette'
import { zoneDrawingOrder, zoneLook, type ZoneKey } from './zones'

/**
 * How a stretch of outline is dashed. `of` zones take turns, and this one goes `turn`th. A plain
 * dashed line has two turns with nobody taking the second.
 */
export type ZoneDash = { turn: number; of: number }

export type ZoneLine = { path: string; dash: ZoneDash | null }

/** Everything drawn for one zone type, wherever it is on the map */
export type ZoneDrawing = {
    zone: ZoneKey
    /** Of its outline. The inside is the same color at `opacity` */
    color: string
    opacity: number
    /** Around all of its tiles: the tint's shape, and what the glow and lines are clipped to */
    outline: string
    lines: ZoneLine[]
}

function byEdgeId(a: OutlineEdge, b: OutlineEdge): number {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Works out each zone's outline. Where an outline runs inside another zone it's dashed, and where
 * several zones share an edge from the same side they take turns, one dash of each color.
 */
export function zoneDrawings(
    grid: Grid,
    zones: MapContent['zones'],
    tileSize: number,
): ZoneDrawing[] {
    const ordered = [...zones].sort(([a], [b]) => zoneDrawingOrder(a, b))
    const zonesAt = (cell: Cell | null): ZoneKey[] =>
        cell
            ? ordered
                  .filter(([, cells]) => cells.has(cellId(cell)))
                  .map(([zone]) => zone)
            : []

    // Edges that zones share, grouped by exactly which zones. The first zone to get there collects
    // them, and every zone in the group draws the same path, so their dashes always line up
    const sharedEdges = new Map<string, OutlineEdge[]>()
    const groupsOf = new Map<ZoneKey, Map<string, ZoneKey[]>>()

    const ownLines = ordered.map(([zone, cells]) => {
        const edges = outlineEdges(grid, cells)
        const solid: OutlineEdge[] = []
        const dashed: OutlineEdge[] = []
        const groups = new Map<string, ZoneKey[]>()
        for (const edge of edges) {
            const outside = zonesAt(edge.outside)
            const inside = zonesAt(edge.inside)
            const sharing = inside.filter((other) => !outside.includes(other))
            if (sharing.length > 1) {
                const key = JSON.stringify(sharing)
                groups.set(key, sharing)
                if (sharing[0] === zone) {
                    sharedEdges.set(key, [
                        ...(sharedEdges.get(key) ?? []),
                        edge,
                    ])
                }
            } else if (inside.length > 1) dashed.push(edge)
            else solid.push(edge)
        }
        groupsOf.set(zone, groups)
        return { zone, cells, solid, dashed }
    })

    const sharedPaths = new Map(
        [...sharedEdges].map(([key, edges]) => [
            key,
            // Sorted, so the dashes don't depend on the order the tiles were painted in
            edgesPath(grid, edges.sort(byEdgeId), tileSize),
        ]),
    )

    return ownLines.map(({ zone, cells, solid, dashed }) => {
        const lines: ZoneLine[] = [
            { path: edgesPath(grid, solid, tileSize), dash: null },
            {
                path: edgesPath(grid, dashed, tileSize),
                dash: { turn: 0, of: 2 },
            },
            ...[...(groupsOf.get(zone) ?? [])].map(([key, sharing]) => ({
                path: sharedPaths.get(key) ?? '',
                dash: { turn: sharing.indexOf(zone), of: sharing.length },
            })),
        ]
        return {
            zone,
            color: solidColor(zoneLook(zone).color),
            opacity: opacityOf(zoneLook(zone).color),
            outline: outlinePath(grid, cells, tileSize),
            lines: lines.filter(({ path }) => path !== ''),
        }
    })
}
