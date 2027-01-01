import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { outlinePath } from '@/lib/grid/outline'
import type { CellId, Grid, LatticePoint } from '@/lib/grid/types'
import { mapLabels } from './map-labels'
import {
    Labels,
    ObjectBorders,
    ObjectFills,
    ZoneLines,
    ZoneTints,
} from './map-layers'
import { MAP_LINE, MAP_LINE_EDGE } from './map-lines'
import type { MapPointer } from './map-pointer'
import type { MapDoc } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { measureLabel } from './measure-label'
import { colorsOn, type Merges } from './objects'
import { REMOVAL_COLOR, warningColor } from './palette'
import { RemovalHatch } from './removal-hatch'
import {
    brushFootprint,
    footprintAt,
    footprintShape,
    tilesToReplace,
    type Brush,
    type EraserSize,
    type Footprint,
    type FootprintShape,
    type Tool,
} from './tools'
import type { Viewport } from './viewport-store'
import { zoneDrawings } from './zone-outlines'

const GHOST_OPACITY = 0.4

type PlacementPreviewProps = {
    doc: MapDoc
    grid: Grid
    tool: Exclude<Tool, 'select'>
    brush: Brush
    eraserSize: EraserSize
    merges: Merges
    /** The tiles that the stroke in progress has painted, which the rest of it joins either way */
    painted?: ReadonlySet<CellId>
    pointer: MapPointer
    /** The middle of the keyboard's tile, or null to follow the pointer */
    keyboardSpot: LatticePoint | null
    /** Shows the type's name on its ghost, like on the map */
    showNames: boolean
    viewport: Viewport
}

/** What the tool is about to place or erase, floating with the pointer, and where it will land */
export function PlacementPreview({
    doc,
    grid,
    tool,
    brush,
    eraserSize,
    merges,
    painted,
    pointer,
    keyboardSpot,
    showNames,
    viewport,
}: PlacementPreviewProps) {
    const { kind } = doc.grid
    const footprint = useMemo(
        () => (tool === 'erase' ? eraserSize : brushFootprint(doc, brush)),
        [tool, eraserSize, doc, brush],
    )
    const shape = useMemo(
        () => footprintShape(kind, footprint),
        [kind, footprint],
    )
    return (
        <g data-testid="placement-preview">
            <Floating
                grid={grid}
                shape={shape}
                pointer={pointer}
                keyboardSpot={keyboardSpot}
            >
                {tool === 'erase' ? (
                    <RemovalHatch {...shape} />
                ) : (
                    <BrushGhost
                        shape={shape}
                        brush={brush}
                        background={doc.colors.background}
                        showNames={showNames}
                        viewport={viewport}
                    />
                )}
            </Floating>
            <LandingOutline
                grid={grid}
                tiles={doc.tiles}
                background={doc.colors.background}
                footprint={footprint}
                brush={tool === 'erase' ? null : brush}
                merges={merges}
                painted={painted}
                pointer={pointer}
                keyboardSpot={keyboardSpot}
            />
        </g>
    )
}

type FloatingProps = {
    grid: Grid
    /** What it's drawn on, and the points it's held by */
    shape: Pick<FootprintShape, 'grid' | 'middle' | 'tileCenter'>
    pointer: MapPointer
    keyboardSpot: LatticePoint | null
    children: React.ReactNode
}

/** Moves with the pointer directly, without rendering */
export function Floating({
    grid,
    shape,
    pointer,
    keyboardSpot,
    children,
}: FloatingProps) {
    const ref = useRef<SVGGElement>(null)

    useLayoutEffect(() => {
        const update = (): void => {
            const ghost = ref.current
            const point = keyboardSpot
                ? grid.toPixels(keyboardSpot, EXPORT_TILE_SIZE)
                : pointer.mapPoint()
            if (!ghost) return
            const isOverTile =
                point && grid.cellAt(grid.toLattice(point, EXPORT_TILE_SIZE))
            if (!isOverTile) return ghost.setAttribute('display', 'none')
            const held = shape.grid.toPixels(
                keyboardSpot ? shape.tileCenter : shape.middle,
                EXPORT_TILE_SIZE,
            )
            ghost.setAttribute(
                'transform',
                `translate(${point.x - held.x} ${point.y - held.y})`,
            )
            ghost.removeAttribute('display')
        }
        update()
        return pointer.subscribe(update)
    }, [grid, shape, pointer, keyboardSpot])

    return (
        <g ref={ref} opacity={GHOST_OPACITY} display="none" data-testid="ghost">
            {children}
        </g>
    )
}

function BrushGhost({
    shape: { grid, cells, anchor },
    brush,
    background,
    showNames,
    viewport,
}: {
    shape: FootprintShape
    brush: Brush
    background: string
    showNames: boolean
    viewport: Viewport
}) {
    const objects = useMemo(() => {
        if (brush.layer !== 'object') return []
        const { color, height, border, name } = brush.type
        return [{ cells, anchor, color, height, border, name }]
    }, [brush, cells, anchor])
    const areas = brush.layer === 'zone' ? [{ zone: brush.zone, cells }] : []
    const drawings = zoneDrawings(
        grid,
        new Map(areas.map(({ zone }) => [zone, cells])),
        EXPORT_TILE_SIZE,
    )
    const labels = mapLabels(
        grid,
        { objects, areas, background },
        EXPORT_TILE_SIZE,
        measureLabel,
        { labels: true, objectNames: showNames },
    )
    return (
        <>
            <ObjectFills grid={grid} objects={objects} />
            <ObjectBorders grid={grid} objects={objects} />
            <ZoneTints zones={drawings} />
            <ZoneLines zones={drawings} />
            <Labels labels={labels} viewport={viewport} />
        </>
    )
}

type TilesProps = { grid: Grid; cells: ReadonlySet<CellId> }

/** What a delete button in the menu would remove, looking just like the eraser's preview */
export function DeletePreview({ grid, cells }: TilesProps) {
    return (
        <g data-testid="delete-preview">
            <g opacity={GHOST_OPACITY}>
                <RemovalHatch grid={grid} cells={cells} />
            </g>
            <DashedOutline grid={grid} cells={cells} color={REMOVAL_COLOR} />
        </g>
    )
}

type LandingOutlineProps = Pick<
    PlacementPreviewProps,
    'grid' | 'merges' | 'painted' | 'pointer' | 'keyboardSpot'
> & {
    tiles: MapDoc['tiles']
    background: string
    footprint: Footprint
    /** Null for the eraser */
    brush: Brush | null
}

function LandingOutline({
    grid,
    tiles,
    background,
    footprint,
    brush,
    merges,
    painted,
    pointer,
    keyboardSpot,
}: LandingOutlineProps) {
    // As text, so it only renders again when the tiles change
    const landing = useSyncExternalStore(pointer.subscribe, () => {
        const point = pointer.mapPoint()
        const spot =
            keyboardSpot ?? (point && grid.toLattice(point, EXPORT_TILE_SIZE))
        return spot ? footprintAt(grid, spot, footprint).join(' ') : ''
    })
    if (landing === '') return null
    const cells = landing.split(' ').filter(isCellId)
    const fill = brush?.layer === 'object' ? brush.type : null
    const replaced = fill
        ? tilesToReplace(tiles, cells, fill, { merges, painted })
        : []
    const replaces = replaced.length > 0
    function color(): string | undefined {
        if (!brush) return REMOVAL_COLOR
        if (!fill || !replaces) return undefined
        return warningColor(
            [fill.color, ...colorsOn(tiles, replaced)],
            background,
        )
    }
    return (
        <g data-testid="landing" data-replaces={replaces || undefined}>
            <DashedOutline grid={grid} cells={new Set(cells)} color={color()} />
        </g>
    )
}

type DashedPathProps = {
    d: string
    /** Left out, it's the map's usual line */
    color?: string
}

export function DashedOutline({
    grid,
    cells,
    color,
}: TilesProps & Pick<DashedPathProps, 'color'>) {
    return (
        <DashedPath
            d={outlinePath(grid, cells, EXPORT_TILE_SIZE)}
            color={color}
        />
    )
}

export function DashedPath({ d, color }: DashedPathProps) {
    return (
        <g fill="none">
            {/* An edge underneath, so it shows over any fill */}
            <path
                d={d}
                stroke={color ? '#000000' : MAP_LINE_EDGE}
                strokeOpacity={0.5}
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={d}
                stroke={color ?? MAP_LINE}
                strokeOpacity={0.85}
                strokeWidth={2}
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
            />
        </g>
    )
}

function isCellId(text: string): text is CellId {
    return /^-?\d+,-?\d+$/.test(text)
}
