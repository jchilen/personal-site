import { WARNING_DASHES, WARNING_LINE } from './layer-styles'
import { MAP_LINE, MAP_LINE_EDGE } from './map-lines'
import type { OffTheMap } from './off-the-map'
import { REMOVAL_COLOR } from './palette'
import { RemovalHatch } from './removal-hatch'

type DashedPathProps = {
    d: string
    /** Left out, it's the map's usual line */
    color?: string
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

/** Around tiles that would be replaced. Its color already stands out from everything there */
export function WarningPath({ d, color }: Required<DashedPathProps>) {
    return (
        <path
            d={d}
            fill="none"
            stroke={color}
            style={{
                strokeWidth: WARNING_LINE,
                strokeDasharray: WARNING_DASHES,
            }}
        />
    )
}

/** What would be lost past the map's edge, drawn in the space around it */
export function OffTheMapTiles({
    beyond: { grid, cells, offset },
    edge,
}: {
    beyond: OffTheMap
    edge: string
}) {
    return (
        <g
            transform={`translate(${offset.x} ${offset.y})`}
            data-testid="off-the-map"
        >
            <RemovalHatch grid={grid} cells={cells} />
            <DashedPath d={edge} color={REMOVAL_COLOR} />
        </g>
    )
}
