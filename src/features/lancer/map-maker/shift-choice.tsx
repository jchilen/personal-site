import { useId } from 'react'
import { cn } from 'cn'
import { choiceItemClass } from '@/components/field-styles'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { ShiftDirection } from '@/lib/grid/types'

const OPTIONS: readonly { direction: ShiftDirection; label: string }[] = [
    { direction: 'left', label: 'Left' },
    { direction: 'right', label: 'Right' },
]

type ShiftChoiceProps = {
    /** Null until one is picked */
    value: ShiftDirection | null
    onChange: (direction: ShiftDirection) => void
    /** Goes up to highlight it again. 0 is no highlight */
    highlight: number
}

/** Which way a hex map moves when its top row changes. Its border is gold until one is picked */
export function ShiftChoice({ value, onChange, highlight }: ShiftChoiceProps) {
    const titleId = useId()
    const noteId = useId()
    return (
        <div
            data-testid="shift-choice"
            className={cn(
                'relative flex flex-col gap-2 border p-3',
                value === null && 'border-primary',
            )}
        >
            {highlight > 0 && (
                <span
                    key={highlight}
                    data-testid="shift-highlight"
                    // The wide layout always has the choice in view
                    className="pointer-events-none absolute inset-0 animate-highlight motion-reduce:animate-none lg:hidden"
                />
            )}
            <p
                id={titleId}
                className="font-heading leading-tight font-semibold"
            >
                Shift the map which way?
            </p>
            <ToggleGroup
                type="single"
                aria-labelledby={titleId}
                aria-describedby={noteId}
                value={value ?? ''}
                onValueChange={(next) => {
                    // Clicking the picked one again sends '', which leaves it picked
                    const option = OPTIONS.find(
                        ({ direction }) => direction === next,
                    )
                    if (option) onChange(option.direction)
                }}
                className="grid w-full grid-cols-2 gap-2"
            >
                {OPTIONS.map(({ direction, label }) => (
                    <ToggleGroupItem
                        key={direction}
                        value={direction}
                        className={cn(
                            choiceItemClass,
                            'h-auto flex-col gap-1 py-2 text-foreground/80',
                        )}
                    >
                        <ShiftPicture direction={direction} />
                        {label}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <p id={noteId} className="text-muted-foreground">
                An odd number of top rows shifts the map half a hex.
            </p>
        </div>
    )
}

// A hex is 12 wide, so half of one is 6, and rows are 10.5 apart
const HEX = 'M0 -7 L6 -3.5 L6 3.5 L0 7 L-6 3.5 L-6 -3.5 Z'
const ROWS = [
    { x: 30, y: 9 },
    { x: 24, y: 19.5 },
]
const HEXES_ACROSS = 3

/** Hex rows where they end up, over dashed ones where they were, and an arrow from one to the other */
function ShiftPicture({ direction }: { direction: ShiftDirection }) {
    const toRight = direction === 'right'
    return (
        <svg
            viewBox="0 0 78 40"
            aria-hidden="true"
            // size-auto keeps the toggle from making it as small as an icon
            className="size-auto h-11"
            fill="none"
            stroke="currentColor"
        >
            {/* Drawn going right, and turned around for left */}
            <g transform={toRight ? undefined : 'translate(78 0) scale(-1 1)'}>
                <g strokeOpacity={0.5} strokeDasharray="1.5 1.5">
                    <HexRows offset={-3} />
                </g>
                {/* Solid underneath the tint, so the dashed ones don't show through */}
                <g className="fill-popover">
                    <HexRows offset={3} />
                </g>
                <g fill="currentColor" fillOpacity={0.25}>
                    <HexRows offset={3} />
                </g>
                <path
                    d="M26 34 H50 M45 30 L50 34 L45 38"
                    strokeWidth={2}
                    strokeLinecap="square"
                />
            </g>
        </svg>
    )
}

function HexRows({ offset }: { offset: number }) {
    return ROWS.flatMap(({ x, y }) =>
        Array.from({ length: HEXES_ACROSS }, (_, i) => (
            <path
                key={`${y} ${i}`}
                d={HEX}
                transform={`translate(${x + 12 * i + offset} ${y})`}
            />
        )),
    )
}
