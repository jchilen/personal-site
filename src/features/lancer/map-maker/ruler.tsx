import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import type { Grid } from '@/lib/grid/types'
import { EXPORT_TILE_SIZE } from './map-text'
import { rulerMarks, RULER_BUTTON_SIZE } from './ruler-numbers'
import { useViewport } from './use-viewport'
import type { Viewport } from './viewport-store'

export type RulerAxis = 'columns' | 'rows'

const TICK = { numbered: 6, plain: 3 }
// How far the numbers move away from the map to make room for ticks
const TICK_ROOM = 8

/** Where a column or row's line crosses the map, in map pixels */
function linePosition(grid: Grid, axis: RulerAxis, index: number): number {
    const cell =
        axis === 'columns' ? { col: index, row: 0 } : { col: 0, row: index }
    const { x, y } = grid.toPixels(grid.center(cell), EXPORT_TILE_SIZE)
    return axis === 'columns' ? x : y
}

type RulerProps = {
    axis: RulerAxis
    grid: Grid
    viewport: Viewport
    lit: readonly number[]
    onChange: (lit: number[]) => void
}

/** The numbers along one side of the map. Clicking one draws its line across the map */
export function Ruler({ axis, grid, viewport, lit, onChange }: RulerProps) {
    const { view, visible } = useViewport(viewport, (state) => state)
    const isColumns = axis === 'columns'
    const { marks, hasTicks } = rulerMarks({
        count: isColumns ? grid.cols : grid.rows,
        positionOf: (index) =>
            linePosition(grid, axis, index) * view.zoom +
            (isColumns ? view.x : view.y),
        length: isColumns ? visible.width : visible.height,
        lit,
    })
    const side = isColumns ? 'left' : 'top'
    // A map smaller than its frame is centered, and the ruler moves in to stay beside it
    const inset = Math.max(0, isColumns ? view.y : view.x)

    return (
        <ToggleGroup.Root
            type="multiple"
            aria-label={isColumns ? 'Columns' : 'Rows'}
            // One Tab stop for the whole ruler, then arrow keys along it
            orientation={isColumns ? 'horizontal' : 'vertical'}
            value={lit.map(String)}
            onValueChange={(values) => onChange(values.map(Number))}
            className={cn(
                'pointer-events-none relative z-1',
                isColumns ? 'h-8' : 'w-8',
            )}
            style={{
                transform: `translate${isColumns ? 'Y' : 'X'}(${inset}px)`,
            }}
        >
            {hasTicks &&
                marks.map(({ index, position, numbered }) => (
                    <span
                        key={index}
                        aria-hidden="true"
                        className={cn(
                            'absolute bg-muted-foreground/60',
                            isColumns ? 'bottom-0 w-px' : 'right-0 h-px',
                        )}
                        style={{
                            [side]: position,
                            [isColumns ? 'height' : 'width']: numbered
                                ? TICK.numbered
                                : TICK.plain,
                        }}
                    />
                ))}
            {marks
                .filter(({ numbered }) => numbered)
                .map(({ index, position }) => (
                    <ToggleGroup.Item
                        key={index}
                        value={String(index)}
                        className={cn(
                            'pointer-events-auto absolute flex items-center justify-center border border-transparent font-heading text-[11px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:z-1 data-[state=on]:border-primary data-[state=on]:bg-background data-[state=on]:font-bold data-[state=on]:text-primary data-[state=on]:hover:border-primary/60',
                            isColumns ? '-translate-x-1/2' : '-translate-y-1/2',
                        )}
                        style={{
                            [side]: position,
                            [isColumns ? 'bottom' : 'right']: hasTicks
                                ? TICK_ROOM
                                : 0,
                            width: RULER_BUTTON_SIZE,
                            height: RULER_BUTTON_SIZE,
                        }}
                    >
                        {index}
                    </ToggleGroup.Item>
                ))}
        </ToggleGroup.Root>
    )
}

/** The dashed line for each highlighted ruler number, drawn over the map */
export function RulerLines({
    grid,
    columns,
    rows,
}: {
    grid: Grid
    columns: readonly number[]
    rows: readonly number[]
}) {
    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    const paths = [
        ...columns.map(
            (col) => `M${linePosition(grid, 'columns', col)} 0V${height}`,
        ),
        ...rows.map((row) => `M0 ${linePosition(grid, 'rows', row)}H${width}`),
    ]
    return paths.map((path) => (
        <g key={path} fill="none">
            {/* Darkened underneath, so the white shows over any fill */}
            <path
                d={path}
                stroke="#000000"
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={path}
                stroke="#ffffff"
                strokeWidth={1.6}
                strokeDasharray="7 5"
                vectorEffect="non-scaling-stroke"
            />
        </g>
    ))
}
