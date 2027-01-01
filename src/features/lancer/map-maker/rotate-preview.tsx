import { useEffect, useMemo } from 'react'
import { cellId } from '@/lib/grid/cells'
import type { Cell, Grid } from '@/lib/grid/types'
import { roomFor } from './custom-shapes'
import type { MapObject } from './derive'
import { DashedPath, OffTheMapTiles, WarningPath } from './landing-lines'
import { mapLabels } from './map-labels'
import { Labels, ObjectBorders, ObjectFills } from './map-layers'
import { EXPORT_TILE_SIZE } from './map-text'
import { measureLabel } from './measure-label'
import { landingPaths, offTheMap, type OffTheMap } from './off-the-map'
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
        () => pastTheEdge(grid, rotation, turned.dropped),
        [grid, rotation, turned],
    )
    // The hexes past the edge can't be seen while the map fills the space it has
    useEffect(() => {
        viewport.makeRoom(beyond && beyond.box)
    }, [viewport, beyond])
    useEffect(() => () => viewport.makeRoom(null), [viewport])

    const paths = landingPaths(
        grid,
        new Set(turned.tiles.keys()),
        turned.replaced,
        beyond,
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
            {beyond && <OffTheMapTiles beyond={beyond} edge={paths.beyond} />}
            <g data-testid="turned-edge">
                <DashedPath d={paths.clear} />
            </g>
            {paths.replaced && (
                <g data-testid="replaced-edge">
                    <WarningPath d={paths.replaced} color={turned.warning} />
                </g>
            )}
        </g>
    )
}

/** Hexes past the edge, and the space they take in the map's pixels. Null if there are none */
function pastTheEdge(
    mapGrid: Grid,
    { kind, pivot }: Rotation,
    dropped: readonly Cell[],
): (OffTheMap & { box: MapBox }) | null {
    if (dropped.length === 0) return null
    const reach = Math.max(
        ...dropped.map((cell) => mapGrid.distance(pivot, cell)),
    )
    const { grid, center } = roomFor(kind, reach)
    const cells = dropped.map((cell) => grid.carry(cell, pivot, center))
    const beyond = offTheMap(
        mapGrid,
        pivot,
        { grid, anchor: center },
        new Set(cells.map(cellId)),
    )
    const { offset } = beyond
    const corners = cells
        .flatMap(grid.corners)
        .map((corner) => grid.toPixels(corner, EXPORT_TILE_SIZE))
    const xs = corners.map((corner) => corner.x + offset.x)
    const ys = corners.map((corner) => corner.y + offset.y)
    const [x, y] = [Math.min(...xs) - SPARE, Math.min(...ys) - SPARE]
    return {
        ...beyond,
        box: {
            x,
            y,
            width: Math.max(...xs) + SPARE - x,
            height: Math.max(...ys) + SPARE - y,
        },
    }
}
