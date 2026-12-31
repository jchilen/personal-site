import {
    useEffect,
    useLayoutEffect,
    useRef,
    type CSSProperties,
    type Dispatch,
    type RefObject,
    type SetStateAction,
} from 'react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import { Hint } from '@/components/hint'
import type { Grid } from '@/lib/grid/types'
import { MAP_LINE, MAP_LINE_EDGE } from './map-lines'
import { EXPORT_TILE_SIZE, tileNumber } from './map-text'
import { rulerMarks, RULER_BUTTON_SIZE } from './ruler-numbers'
import { useViewport } from './use-viewport'
import type { Viewport, ViewportState } from './viewport-store'

export type RulerAxis = 'columns' | 'rows'

/** One column or row, counting from 0 */
export type RulerNumber = { axis: RulerAxis; index: number }

type SetNumber = Dispatch<SetStateAction<RulerNumber | null>>

/** Which number has the mouse over it, and which has keyboard focus */
type PointingProps = { onHover: SetNumber; onKeyboardFocus: SetNumber }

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

/** The first and last marks between the ends of the ruler, or none */
function marksInView(
    grid: Grid,
    axis: RulerAxis,
    count: number,
    { view, visible }: ViewportState,
): number[] {
    const [start, length] =
        axis === 'columns' ? [view.x, visible.width] : [view.y, visible.height]
    const indexes = Array.from({ length: count }, (_, index) => index).filter(
        (index) => {
            const at = linePosition(grid, axis, index) * view.zoom + start
            return at >= 0 && at <= length
        },
    )
    return indexes.length > 0 ? [indexes[0], indexes[indexes.length - 1]] : []
}

/** Moves the ruler along with the map, without rendering anything */
function useMovingRuler(
    viewport: Viewport,
    rulerRef: RefObject<HTMLElement | null>,
    axis: RulerAxis,
): void {
    useLayoutEffect(() => {
        // In whole screen pixels, so the numbers and ticks stay sharp
        const sharp = (length: number): number =>
            Math.round(length * devicePixelRatio) / devicePixelRatio
        const update = (): void => {
            const { x, y } = viewport.getState().view
            // A map smaller than its frame is centered, and the ruler moves in to stay beside it
            const [right, down] =
                axis === 'columns' ? [x, Math.max(0, y)] : [Math.max(0, x), y]
            if (rulerRef.current) {
                rulerRef.current.style.transform = `translate(${sharp(right)}px, ${sharp(down)}px)`
            }
        }
        update()
        return viewport.subscribe(update)
    }, [viewport, rulerRef, axis])
}

type RulerProps = PointingProps & {
    axis: RulerAxis
    grid: Grid
    viewport: Viewport
    lit: readonly number[]
    onChange: (lit: number[]) => void
}

/** The numbers along one side of the map. Clicking one draws its line across the map */
export function Ruler({
    axis,
    grid,
    viewport,
    lit,
    onChange,
    onHover,
    onKeyboardFocus,
}: RulerProps) {
    const isColumns = axis === 'columns'
    const count = isColumns ? grid.cols : grid.rows
    const zoom = useViewport(viewport, ({ view }) => view.zoom)
    // As text, so panning only renders this again when a mark comes into view or leaves it
    const inView = useViewport(viewport, (state) =>
        marksInView(grid, axis, count, state).join(' '),
    )
    const [first, last] = inView.split(' ').map(Number)
    const { marks: allMarks, hasTicks } = rulerMarks({
        count,
        positionOf: (index) => linePosition(grid, axis, index) * zoom,
        length: Infinity,
        lit,
    })
    const marks = allMarks.filter(
        ({ index }) => index >= first && index <= last,
    )
    const side = isColumns ? 'left' : 'top'
    const rulerRef = useRef<HTMLDivElement>(null)
    useMovingRuler(viewport, rulerRef, axis)

    return (
        <ToggleGroup.Root
            ref={rulerRef}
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
                    <RulerButton
                        key={index}
                        axis={axis}
                        index={index}
                        isLit={lit.includes(index)}
                        onHover={onHover}
                        onKeyboardFocus={onKeyboardFocus}
                        style={{
                            [side]: position,
                            [isColumns ? 'bottom' : 'right']: hasTicks
                                ? TICK_ROOM
                                : 0,
                        }}
                    />
                ))}
        </ToggleGroup.Root>
    )
}

type RulerButtonProps = RulerNumber &
    PointingProps & {
        isLit: boolean
        style: CSSProperties
    }

function RulerButton({
    axis,
    index,
    isLit,
    onHover,
    onKeyboardFocus,
    style,
}: RulerButtonProps) {
    const isColumn = axis === 'columns'

    // Zooming can take the number away, and then the browser never says that the pointer or focus left it
    useEffect(() => {
        const forget = (last: RulerNumber | null): RulerNumber | null =>
            last?.axis === axis && last.index === index ? null : last
        return () => {
            onHover(forget)
            onKeyboardFocus(forget)
        }
    }, [axis, index, onHover, onKeyboardFocus])

    return (
        <Hint
            label={isLit ? 'Remove this line' : 'Draw a line from here'}
            // Away from the ruler's other numbers
            side={isColumn ? 'top' : 'left'}
        >
            <ToggleGroup.Item
                aria-label={`${isLit ? 'Remove the' : 'Draw a'} line at ${isColumn ? 'column' : 'row'} ${tileNumber(index)}`}
                value={String(index)}
                onPointerEnter={({ pointerType }) => {
                    if (pointerType !== 'touch') onHover({ axis, index })
                }}
                onPointerLeave={() => onHover(null)}
                onFocus={({ currentTarget }) => {
                    if (currentTarget.matches(':focus-visible'))
                        onKeyboardFocus({ axis, index })
                }}
                onBlur={() => onKeyboardFocus(null)}
                className={cn(
                    'pointer-events-auto absolute flex items-center justify-center border border-transparent font-heading text-[11px] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    // A faint version of how it looks with a line
                    'data-[state=off]:hover:border-primary/55 data-[state=off]:hover:bg-card data-[state=off]:hover:font-semibold data-[state=off]:hover:text-primary data-[state=off]:focus-visible:border-primary/55 data-[state=off]:focus-visible:bg-card data-[state=off]:focus-visible:font-semibold data-[state=off]:focus-visible:text-primary',
                    'data-[state=on]:z-1 data-[state=on]:border-primary data-[state=on]:bg-background data-[state=on]:font-bold data-[state=on]:text-primary data-[state=on]:hover:border-primary/60',
                    isColumn ? '-translate-x-1/2' : '-translate-y-1/2',
                )}
                style={{
                    ...style,
                    width: RULER_BUTTON_SIZE,
                    height: RULER_BUTTON_SIZE,
                }}
            >
                {tileNumber(index)}
            </ToggleGroup.Item>
        </Hint>
    )
}

type RulerLinesProps = {
    grid: Grid
    columns: readonly number[]
    rows: readonly number[]
    /** The numbers under the mouse and with keyboard focus */
    pointedAt: readonly (RulerNumber | null)[]
}

/**
 * The dashed line for each highlighted ruler number, drawn over the map. A number being pointed at
 * gets a faint preview of its line, or has the line it already has picked out
 */
export function RulerLines({
    grid,
    columns,
    rows,
    pointedAt,
}: RulerLinesProps) {
    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    const pathOf = ({ axis, index }: RulerNumber): string => {
        const at = linePosition(grid, axis, index)
        return axis === 'columns' ? `M${at} 0V${height}` : `M0 ${at}H${width}`
    }
    const lit = [
        ...columns.map((index) => pathOf({ axis: 'columns', index })),
        ...rows.map((index) => pathOf({ axis: 'rows', index })),
    ]
    const pointed = new Set(
        pointedAt.filter((number) => number !== null).map(pathOf),
    )
    return [...new Set([...lit, ...pointed])].map((path) => {
        const isPreview = !lit.includes(path)
        const isPointed = pointed.has(path)
        return (
            <g
                key={path}
                fill="none"
                data-testid={isPreview ? 'ruler-preview' : 'ruler-line'}
                className={cn(isPreview && 'opacity-55')}
            >
                {/* An edge underneath, so the line shows over any fill */}
                <path
                    d={path}
                    stroke={isPointed ? '#000000' : MAP_LINE_EDGE}
                    strokeWidth={4}
                    vectorEffect="non-scaling-stroke"
                />
                <path
                    d={path}
                    strokeWidth={1.6}
                    strokeDasharray="7 5"
                    vectorEffect="non-scaling-stroke"
                    stroke={isPointed ? 'var(--primary)' : MAP_LINE}
                />
            </g>
        )
    })
}
