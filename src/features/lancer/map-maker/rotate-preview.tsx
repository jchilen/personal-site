import { useEffect, useMemo } from 'react'
import { cellId } from '@/lib/grid/cells'
import { edgesPath, outlineEdges, type OutlineEdge } from '@/lib/grid/outline'
import type { Cell, CellId, Grid, LatticePoint } from '@/lib/grid/types'
import { roomFor } from './custom-shapes'
import type { MapObject } from './derive'
import { mapLabels } from './map-labels'
import { Labels, ObjectBorders, ObjectFills } from './map-layers'
import { EXPORT_TILE_SIZE } from './map-text'
import { measureLabel } from './measure-label'
import { REMOVAL_COLOR, REPLACE_COLOR } from './palette'
import { DashedPath } from './placement-preview'
import { RemovalHatch } from './removal-hatch'
import type { Rotation, Turned } from './rotation'
import type { MapBox } from './viewport'
import type { Viewport } from './viewport-store'

const STARTED_OPACITY = 0.3
/** Around what's past the edge, in map pixels, so its dashes aren't cut off */
const SPARE = EXPORT_TILE_SIZE / 10

type RotatePreviewProps = {
    grid: Grid
    rotation: Rotation
    turned: Turned
    showNames: boolean
    viewport: Viewport
}

/** An object before and after it's turned: faded where it is, and drawn the way it would land */
export function RotatePreview({
    grid,
    rotation,
    turned,
    showNames,
    viewport,
}: RotatePreviewProps) {
    const { object, rest } = rotation
    const objects = useMemo(
        (): MapObject[] =>
            turned.landed.map(({ cells }) => ({
                ...object,
                cells,
                anchor: cells.has(cellId(rotation.pivot))
                    ? cellId(rotation.pivot)
                    : undefined,
            })),
        [object, rotation, turned],
    )
    const labels = useMemo(
        () =>
            mapLabels(
                grid,
                {
                    objects,
                    areas: [],
                    background: rest.colors.background,
                },
                EXPORT_TILE_SIZE,
                measureLabel,
                { labels: true, objectNames: showNames },
            ),
        [grid, objects, rest, showNames],
    )
    const beyond = useMemo(
        () => offTheMap(grid, rotation, turned.dropped),
        [grid, rotation, turned],
    )
    // The hexes past the edge can't be seen while the map fills the space it has
    useEffect(() => {
        viewport.makeRoom(beyond && beyond.box)
    }, [viewport, beyond])
    useEffect(() => () => viewport.makeRoom(null), [viewport])

    // Each side of a hex has one color, or the dashes of two would fill each other's gaps
    const landed = new Set(turned.tiles.keys())
    const replaced = outlineEdges(grid, turned.replaced)
    const replacedSides = new Set(replaced.map((edge) => sideKey(edge)))
    const beyondSides = new Set(
        beyond?.edges.map((edge) => sideKey(edge, beyond.shift)),
    )
    const clear = outlineEdges(grid, landed).filter(
        (edge) =>
            !replacedSides.has(sideKey(edge)) &&
            !beyondSides.has(sideKey(edge)),
    )
    const started = [object]
    return (
        <g data-testid="rotate-preview">
            <g opacity={STARTED_OPACITY}>
                <ObjectFills grid={grid} objects={started} />
                <ObjectBorders grid={grid} objects={started} />
            </g>
            <ObjectFills grid={grid} objects={objects} />
            <ObjectBorders grid={grid} objects={objects} />
            <Labels labels={labels} viewport={viewport} />
            {beyond && (
                <g transform={beyond.transform} data-testid="beyond-the-map">
                    <RemovalHatch grid={beyond.grid} cells={beyond.cells} />
                    <DashedPath
                        d={edgesPath(
                            beyond.grid,
                            beyond.edges.filter(
                                (edge) =>
                                    !replacedSides.has(
                                        sideKey(edge, beyond.shift),
                                    ),
                            ),
                            EXPORT_TILE_SIZE,
                        )}
                        color={REMOVAL_COLOR}
                    />
                </g>
            )}
            <g data-testid="turned-edge">
                <DashedPath d={edgesPath(grid, clear, EXPORT_TILE_SIZE)} />
            </g>
            {replaced.length > 0 && (
                <g data-testid="replaced-edge">
                    <DashedPath
                        d={edgesPath(grid, replaced, EXPORT_TILE_SIZE)}
                        color={REPLACE_COLOR}
                    />
                </g>
            )}
        </g>
    )
}

const IN_PLACE: LatticePoint = { x: 0, y: 0 }

/** The same for the tiles on both sides of it */
function sideKey({ from, to }: OutlineEdge, { x, y } = IN_PLACE): string {
    return [from, to]
        .map((point) => `${point.x + x},${point.y + y}`)
        .sort()
        .join(' ')
}

type Beyond = {
    grid: Grid
    cells: ReadonlySet<CellId>
    edges: readonly OutlineEdge[]
    /** From that grid's spots to the map's */
    shift: LatticePoint
    transform: string
    /** Where they are, in the map's pixels */
    box: MapBox
}

/** Tiles past the map's edge, on a larger grid that has them. Null if there are none */
function offTheMap(
    mapGrid: Grid,
    { kind, pivot }: Rotation,
    dropped: readonly Cell[],
): Beyond | null {
    if (dropped.length === 0) return null
    const reach = Math.max(
        ...dropped.map((cell) => mapGrid.distance(pivot, cell)),
    )
    const { grid, center } = roomFor(kind, reach)
    const cells = dropped.map((cell) => grid.carry(cell, pivot, center))
    const ids = new Set(cells.map(cellId))

    const [here, there] = [mapGrid.center(pivot), grid.center(center)]
    const shift = { x: here.x - there.x, y: here.y - there.y }
    const pixels = mapGrid.toPixels(here, EXPORT_TILE_SIZE)
    const from = grid.toPixels(there, EXPORT_TILE_SIZE)
    const [dx, dy] = [pixels.x - from.x, pixels.y - from.y]
    const corners = cells
        .flatMap(grid.corners)
        .map((corner) => grid.toPixels(corner, EXPORT_TILE_SIZE))
    const x = Math.min(...corners.map((corner) => corner.x)) + dx - SPARE
    const y = Math.min(...corners.map((corner) => corner.y)) + dy - SPARE
    return {
        grid,
        cells: ids,
        edges: outlineEdges(grid, ids),
        shift,
        transform: `translate(${dx} ${dy})`,
        box: {
            x,
            y,
            width:
                Math.max(...corners.map((corner) => corner.x)) + dx + SPARE - x,
            height:
                Math.max(...corners.map((corner) => corner.y)) + dy + SPARE - y,
        },
    }
}
