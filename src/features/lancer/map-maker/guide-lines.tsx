import { useSyncExternalStore } from 'react'
import type { Grid, LatticePoint, PixelPoint } from '@/lib/grid/types'
import { cn } from 'cn'
import { clamp } from '@/lib/grid/cells'
import { guideLabel, isDeadCenter } from './guide'
import { MAP_LINE, MAP_LINE_EDGE } from './map-lines'
import type { MapPointer } from './map-pointer'
import { EXPORT_TILE_SIZE } from './map-text'
import type { Viewport } from './viewport-store'

/** The crosshair through a point */
export function GuideLines({
    grid,
    point,
}: {
    grid: Grid
    point: LatticePoint
}) {
    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    const { x, y } = grid.toPixels(point, EXPORT_TILE_SIZE)
    const lines = [`M${x} 0V${height}`, `M0 ${y}H${width}`]
    return (
        <g fill="none" data-testid="guide">
            {/* Both edges first, so neither one crosses the other line */}
            {lines.map((line) => (
                <path
                    key={line}
                    d={line}
                    stroke={MAP_LINE_EDGE}
                    strokeWidth={6}
                    vectorEffect="non-scaling-stroke"
                />
            ))}
            {lines.map((line) => (
                <path
                    key={line}
                    d={line}
                    stroke={MAP_LINE}
                    strokeWidth={3}
                    vectorEffect="non-scaling-stroke"
                />
            ))}
        </g>
    )
}

/** A small cross at the exact center of the map, to aim for while placing the guide */
export function CenterMarker({ grid }: { grid: Grid }) {
    const { x, y } = grid.toPixels(grid.middle, EXPORT_TILE_SIZE)
    const reach = EXPORT_TILE_SIZE / 2
    // Each arm starts from the middle, so the dashes come out the same on all four
    const arms = [
        `M${x} ${y}h${reach}`,
        `M${x} ${y}h${-reach}`,
        `M${x} ${y}v${reach}`,
        `M${x} ${y}v${-reach}`,
    ].join('')
    return (
        <g fill="none" opacity={0.65} data-testid="center-marker">
            {/* An edge underneath, so it shows over any fill */}
            <path
                d={arms}
                stroke={MAP_LINE_EDGE}
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={arms}
                stroke={MAP_LINE}
                strokeWidth={2}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
            />
        </g>
    )
}

type PlacingGuideProps = {
    grid: Grid
    pointer: MapPointer
    /** Where the arrow keys have it, or null to follow the pointer */
    keyboardSpot: LatticePoint | null
}

/** Where the crosshair would go. As text, so it only renders again when that changes */
function useSnappedSpot({
    grid,
    pointer,
    keyboardSpot,
}: PlacingGuideProps): LatticePoint | null {
    const spot = useSyncExternalStore(pointer.subscribe, () => {
        const point = pointer.mapPoint()
        if (keyboardSpot || !point) return null
        const { x, y } = grid.snapPoint(grid.toLattice(point, EXPORT_TILE_SIZE))
        return `${x},${y}`
    })
    if (keyboardSpot) return keyboardSpot
    if (!spot) return null
    const [x, y] = spot.split(',').map(Number)
    return { x, y }
}

/** The crosshair before it's placed */
export function PlacingGuide(props: PlacingGuideProps) {
    const spot = useSnappedSpot(props)
    return spot && <GuideLines grid={props.grid} point={spot} />
}

const LABEL_ROOM = { width: 130, height: 48 }
const DEAD_CENTER_ROOM = { ...LABEL_ROOM, width: 230 }

/** Its coordinates, beside the crosshair and always the same size */
export function PlacingGuideLabel({
    viewport,
    ...props
}: PlacingGuideProps & { viewport: Viewport }) {
    const { grid, pointer } = props
    const spot = useSnappedSpot(props)
    const position = useSyncExternalStore(viewport.subscribe, () => {
        if (!spot) return ''
        const { x, y, zoom } = viewport.getState().view
        const point = grid.toPixels(spot, EXPORT_TILE_SIZE)
        return `${Math.round(point.x * zoom + x)},${Math.round(point.y * zoom + y)}`
    })
    if (!spot) return null
    const [left, top] = position.split(',').map(Number)
    const at: PixelPoint = { x: left, y: top }
    const isTouch = pointer.getSpot()?.isTouch ?? false
    const { width } = viewport.getState().visible
    const room = isDeadCenter(grid, spot) ? DEAD_CENTER_ROOM : LABEL_ROOM
    const onLeft = at.x > width - room.width
    // On a phone, the longer label can be too wide for either side
    const isCentered = onLeft && at.x < room.width
    // A finger would cover anything right beside the crosshair
    const above = isTouch ? 64 : 12
    const isBelow = at.y < room.height + above
    return (
        <span
            aria-hidden="true"
            data-testid="guide-label"
            className={cn(
                'pointer-events-none absolute border bg-popover px-2 py-1 font-heading text-sm font-semibold whitespace-nowrap text-popover-foreground tabular-nums',
                onLeft && '-translate-x-full',
                isCentered && '-translate-x-1/2',
                !isBelow && '-translate-y-full',
            )}
            style={{
                left: isCentered
                    ? clamp(at.x, room.width / 2, width - room.width / 2)
                    : at.x + (onLeft ? -12 : 12),
                top: at.y + (isBelow ? 12 : -above),
            }}
        >
            {guideLabel(grid, spot)}
        </span>
    )
}
