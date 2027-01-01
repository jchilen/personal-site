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

/** Which way a hex map moves when its top row changes. It's gold and says so until one is picked */
export function ShiftChoice({ value, onChange, highlight }: ShiftChoiceProps) {
    const titleId = useId()
    const noteId = useId()
    const isRequired = value === null
    return (
        <div
            data-testid="shift-choice"
            className={cn(
                // Its own layer, so the highlight can sit behind everything in it
                'relative isolate flex flex-col gap-2 border p-3',
                isRequired && 'border-primary bg-primary/10',
            )}
        >
            {highlight > 0 && (
                <span
                    key={highlight}
                    data-testid="shift-highlight"
                    // The wide layout always has the choice in view
                    className="pointer-events-none absolute inset-0 -z-10 animate-highlight motion-reduce:animate-none lg:hidden"
                />
            )}
            {/* Tighter than a panel heading, so the tag fits beside it */}
            <p className="font-heading text-xs font-semibold tracking-[0.17em] text-primary uppercase">
                <span id={titleId}>Shift existing map</span>{' '}
                {/* Keeps its space once it's hidden, so the buttons don't move when one is clicked */}
                <span
                    className={cn(
                        'inline-block bg-primary px-1 text-[0.625rem]/4 tracking-wider text-primary-foreground',
                        !isRequired && 'invisible',
                    )}
                >
                    Required
                </span>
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
                className="flex gap-2"
            >
                {OPTIONS.map(({ direction, label }) => (
                    <ToggleGroupItem
                        key={direction}
                        value={direction}
                        className={cn(
                            choiceItemClass,
                            // Solid, so the tint doesn't show through
                            'bg-popover px-3 text-foreground/80 hover:bg-popover',
                        )}
                    >
                        {label}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <p id={noteId} className="text-muted-foreground">
                An odd number of top rows shifts the map half a hex. Pick a
                direction to continue.
            </p>
        </div>
    )
}
