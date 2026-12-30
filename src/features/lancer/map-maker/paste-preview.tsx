import { useMemo, useSyncExternalStore } from 'react'
import { cellId, parseCellId } from '@/lib/grid/cells'
import { outlinePath } from '@/lib/grid/outline'
import type { CellId, Grid, LatticePoint } from '@/lib/grid/types'
import {
    copyShape,
    landCopy,
    zonesWithoutRoom,
    type MapCopy,
} from './clipboard'
import { mapObjects, placeText, zoneAreas } from './derive'
import { mapLabels } from './map-labels'
import { Labels, ObjectFills, Zone } from './map-layers'
import type { MapPointer } from './map-pointer'
import type { MapDoc } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { measureLabel } from './measure-label'
import { LANDING_COLOR, REPLACE_COLOR } from './palette'
import { DashedOutline, Floating } from './placement-preview'
import type { Viewport } from './viewport-store'
import { zoneDrawings } from './zone-outlines'

type PastePreviewProps = {
    doc: MapDoc
    grid: Grid
    copy: MapCopy
    pointer: MapPointer
    /** The middle of the keyboard's tile, or null to follow the pointer */
    keyboardSpot: LatticePoint | null
    showNames: boolean
    viewport: Viewport
}

/** The copy about to be placed, floating with the pointer, and where it will land */
export function PastePreview({
    doc,
    grid,
    copy,
    pointer,
    keyboardSpot,
    showNames,
    viewport,
}: PastePreviewProps) {
    // As text, so it only renders again when the tile under the pointer changes
    const over = useSyncExternalStore(pointer.subscribe, () => {
        const point = pointer.mapPoint()
        const spot =
            keyboardSpot ?? (point && grid.toLattice(point, EXPORT_TILE_SIZE))
        const cell = spot && grid.cellAt(spot)
        return cell ? cellId(cell) : null
    })
    const landing = useMemo(
        () => over && landCopy(doc, copy, parseCellId(over)),
        [doc, copy, over],
    )

    const noRoom = zonesWithoutRoom(doc, copy.zones.keys()).join('\n')
    const shape = useMemo(() => {
        const left = noRoom.split('\n')
        const zones = new Map(
            [...copy.zones].filter(([zone]) => !left.includes(zone)),
        )
        const { content, grid, anchor, place } = copyShape({ ...copy, zones })
        const middle = grid.center(anchor)
        return { content, place, held: { grid, middle, tileCenter: middle } }
    }, [copy, noRoom])

    const landed = landing && [
        ...landing.tiles.keys(),
        ...[...landing.zones.values()].flatMap((cells) => [...cells]),
    ]
    return (
        <g data-testid="paste-preview">
            <Floating
                grid={grid}
                shape={shape.held}
                pointer={pointer}
                keyboardSpot={keyboardSpot}
            >
                <CopyGhost
                    {...shape}
                    grid={shape.held.grid}
                    showNames={showNames}
                    viewport={viewport}
                />
                {landing && landing.dropped.length > 0 && (
                    <path
                        d={outlinePath(
                            shape.held.grid,
                            new Set(landing.dropped.map(shape.place)),
                            EXPORT_TILE_SIZE,
                        )}
                        fill={REPLACE_COLOR}
                        fillRule="evenodd"
                        data-testid="off-the-map"
                    />
                )}
            </Floating>
            {landing && landed && landed.length > 0 && (
                <g
                    data-testid="landing"
                    data-replaces={landing.replaces || undefined}
                >
                    <DashedOutline
                        grid={grid}
                        cells={new Set<CellId>(landed)}
                        color={landing.replaces ? REPLACE_COLOR : LANDING_COLOR}
                    />
                </g>
            )}
        </g>
    )
}

type CopyGhostProps = Pick<ReturnType<typeof copyShape>, 'content' | 'grid'> & {
    showNames: boolean
    viewport: Viewport
}

function CopyGhost({ content, grid, showNames, viewport }: CopyGhostProps) {
    const { objects, zones, labels } = useMemo(() => {
        const objects = mapObjects(content)
        return {
            objects,
            zones: zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE),
            labels: mapLabels(
                grid,
                placeText(grid, objects, zoneAreas(content)),
                EXPORT_TILE_SIZE,
                measureLabel,
                { labels: true, objectNames: showNames },
            ),
        }
    }, [content, grid, showNames])
    return (
        <>
            <ObjectFills grid={grid} objects={objects} />
            {zones.map((drawing) => (
                <Zone key={drawing.zone} drawing={drawing} />
            ))}
            <Labels labels={labels} viewport={viewport} />
        </>
    )
}
