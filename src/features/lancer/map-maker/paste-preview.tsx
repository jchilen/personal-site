import { useMemo, useSyncExternalStore } from 'react'
import { cellId, parseCellId } from '@/lib/grid/cells'
import type { CellId, Grid, LatticePoint } from '@/lib/grid/types'
import {
    copyShape,
    landCopy,
    zonesWithoutRoom,
    type MapCopy,
} from './clipboard'
import { mapObjects, zoneAreas } from './derive'
import { DashedPath, OffTheMapTiles, WarningPath } from './landing-lines'
import { mapLabels } from './map-labels'
import {
    Labels,
    ObjectBorders,
    ObjectFills,
    TouchingLines,
    ZoneLines,
    ZoneTints,
} from './map-layers'
import type { MapPointer } from './map-pointer'
import type { MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { measureLabel } from './measure-label'
import { tileUnder, type Move } from './move'
import { colorsOn, type Merges } from './objects'
import { landingPaths, offTheMap } from './off-the-map'
import { warningColor } from './palette'
import { Floating } from './placement-preview'
import type { Viewport } from './viewport-store'
import { zoneDrawings } from './zone-outlines'

const MIDDLE: LatticePoint = { x: 0, y: 0 }
const NONE: ReadonlySet<CellId> = new Set()

type PastePreviewProps = {
    map: MapContent
    grid: Grid
    copy: MapCopy
    /** How far from the middle of its anchor the pointer holds it */
    grip?: LatticePoint
    merges: Merges
    pointer: MapPointer
    /** The middle of the keyboard's tile, or null to follow the pointer */
    keyboardSpot: LatticePoint | null
    showNames: boolean
    viewport: Viewport
}

/** The copy about to be placed, floating with the pointer, and where it will land */
export function PastePreview({
    map,
    grid,
    copy,
    grip = MIDDLE,
    merges,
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
        const cell = spot && tileUnder(map, spot, grip)
        return cell ? cellId(cell) : null
    })
    const landing = useMemo(
        () => over && landCopy(map, copy, parseCellId(over), merges),
        [map, copy, over, merges],
    )

    const noRoom = zonesWithoutRoom(map, copy.zones.keys()).join('\n')
    const shape = useMemo(() => {
        const left = noRoom.split('\n')
        const zones = new Map(
            [...copy.zones].filter(([zone]) => !left.includes(zone)),
        )
        const { content, grid, anchor, place } = copyShape({ ...copy, zones })
        const tileCenter = grid.center(anchor)
        const middle = { x: tileCenter.x + grip.x, y: tileCenter.y + grip.y }
        return { content, place, held: { grid, anchor, middle, tileCenter } }
    }, [copy, noRoom, grip])

    const replaces = landing !== null && landing.replaced.length > 0
    const warning = (): string =>
        warningColor(
            [
                ...colorsOn(copy.tiles, copy.tiles.keys()),
                ...colorsOn(map.tiles, landing?.replaced ?? []),
            ],
            map.colors.background,
        )
    const lines = useMemo(() => {
        if (!over || !landing) return null
        const landed = new Set([
            ...landing.tiles.keys(),
            ...[...landing.zones.values()].flatMap((cells) => [...cells]),
        ])
        const { place, held } = shape
        const beyond =
            landing.dropped.length > 0
                ? offTheMap(
                      grid,
                      parseCellId(over),
                      held,
                      new Set(landing.dropped.map(place)),
                  )
                : null
        // The warning goes around everything that lands, not only what's replaced
        const warned = landing.replaced.length > 0 ? landed : NONE
        return {
            landed,
            beyond,
            paths: landingPaths(grid, landed, warned, beyond),
        }
    }, [grid, over, landing, shape])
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
                    background={map.colors.background}
                    showNames={showNames}
                    viewport={viewport}
                />
            </Floating>
            {lines?.beyond && (
                <OffTheMapTiles
                    beyond={lines.beyond}
                    edge={lines.paths.beyond}
                />
            )}
            {lines && lines.landed.size > 0 && (
                <g data-testid="landing" data-replaces={replaces || undefined}>
                    {replaces ? (
                        <WarningPath
                            d={lines.paths.replaced}
                            color={warning()}
                        />
                    ) : (
                        <DashedPath d={lines.paths.clear} />
                    )}
                </g>
            )}
        </g>
    )
}

const MOVED_OPACITY = 0.25

type MovePreviewProps = Pick<
    PastePreviewProps,
    'grid' | 'merges' | 'pointer' | 'showNames' | 'viewport'
> & { move: Move }

/** What's being moved: faded where it started, floating with the pointer, and where it will land */
export function MovePreview({ move, merges, ...props }: MovePreviewProps) {
    const { copy, grip, rest } = move
    const started = useMemo(
        () => ({ grid: rest.grid, tiles: copy.tiles, zones: copy.zones }),
        [rest, copy],
    )
    return (
        <>
            <g opacity={MOVED_OPACITY} data-testid="move-start">
                <CopyGhost
                    content={started}
                    background={rest.colors.background}
                    {...props}
                />
            </g>
            <PastePreview
                map={rest}
                copy={copy}
                grip={grip}
                merges={merges}
                keyboardSpot={null}
                {...props}
            />
        </>
    )
}

type CopyGhostProps = Pick<ReturnType<typeof copyShape>, 'content' | 'grid'> & {
    background: string
    showNames: boolean
    viewport: Viewport
}

function CopyGhost({
    content,
    grid,
    background,
    showNames,
    viewport,
}: CopyGhostProps) {
    const { objects, zones, labels } = useMemo(() => {
        const objects = mapObjects(content)
        return {
            objects,
            zones: zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE),
            labels: mapLabels(
                grid,
                { objects, areas: zoneAreas(content), background },
                EXPORT_TILE_SIZE,
                measureLabel,
                { labels: true, objectNames: showNames },
            ),
        }
    }, [content, grid, background, showNames])
    return (
        <>
            <ObjectFills grid={grid} objects={objects} />
            <ZoneTints zones={zones} />
            <ObjectBorders grid={grid} objects={objects} />
            <TouchingLines grid={grid} tiles={content.tiles} />
            <ZoneLines zones={zones} />
            <Labels labels={labels} viewport={viewport} />
        </>
    )
}
