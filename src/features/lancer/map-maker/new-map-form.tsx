import { useId, useState, type FormEvent } from 'react'
import { cn } from 'cn'
import { Choice } from '@/components/choice'
import { lockedButtonClass, numberInputClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { glideClass } from '@/components/motion-styles'
import { Stepper } from '@/components/stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useNumberField } from '@/hooks/use-number-field'
import { animateLayout } from '@/lib/animate-layout'
import { lowerLimitReason, upperLimitReason } from '@/lib/limit-reasons'
import { LOCK_REASONS } from './lock-reasons'
import {
    MAX_MAP_SIZE,
    MIN_MAP_SIZE,
    type GridKind,
    type GridSize,
} from './map-state'
import { exportSizeLabel } from './map-text'
import { notALogin } from './not-a-login'
import { loadNewMapChoices, storeNewMapChoices } from './page-settings-storage'

const GRID_OPTIONS: [GridKind, string][] = [
    ['hex', 'Hex'],
    ['square', 'Square'],
]

/** Picks a new map's grid and size, starting from the last ones you created with */
export function NewMapForm({
    onCreate,
}: {
    onCreate: (size: GridSize) => void
}) {
    const [saved] = useState(loadNewMapChoices)
    const [kind, setKind] = useState(saved.kind)
    const limits = { min: MIN_MAP_SIZE, max: MAX_MAP_SIZE }
    const width = useNumberField({ ...limits, initial: saved.cols })
    const height = useNumberField({ ...limits, initial: saved.rows })

    const size = kind && { kind, cols: width.number, rows: height.number }
    const lockedReason = size ? null : LOCK_REASONS.noGridType

    // The first pick makes room for the export size, so what's below it glides down
    function pickKind(next: GridKind): void {
        if (kind) setKind(next)
        else animateLayout(() => setKind(next))
    }

    function submit(event: FormEvent): void {
        event.preventDefault()
        if (!size) return
        storeNewMapChoices(size)
        onCreate(size)
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-5">
            <Choice
                label="Grid"
                value={kind}
                options={GRID_OPTIONS}
                onChange={pickKind}
            />
            <div className="flex flex-wrap gap-x-6 gap-y-4">
                <LengthField label="Width" field={width} />
                <LengthField label="Height" field={height} />
            </div>
            {size && (
                <p className="text-sm text-muted-foreground">
                    Export size: {exportSizeLabel(size)}
                </p>
            )}
            <Hint label={lockedReason}>
                <Button
                    type="submit"
                    // Locked, it's outlined, since the stripes don't show on solid gold
                    variant={lockedReason ? 'outline' : 'default'}
                    aria-disabled={lockedReason !== null}
                    className={cn(
                        glideClass,
                        lockedReason && lockedButtonClass,
                    )}
                >
                    Create map
                </Button>
            </Hint>
        </form>
    )
}

function LengthField({
    label,
    field,
}: {
    label: string
    field: ReturnType<typeof useNumberField>
}) {
    const id = useId()
    const { number, setNumber, inputProps } = field

    return (
        <Stepper
            stacked
            label={label}
            labelFor={id}
            decreaseLabel={`Decrease ${label.toLowerCase()}`}
            increaseLabel={`Increase ${label.toLowerCase()}`}
            decreaseLockedReason={
                number <= MIN_MAP_SIZE
                    ? lowerLimitReason(MIN_MAP_SIZE)
                    : undefined
            }
            increaseLockedReason={
                number >= MAX_MAP_SIZE
                    ? upperLimitReason(MAX_MAP_SIZE)
                    : undefined
            }
            onDecrease={() => setNumber(number - 1)}
            onIncrease={() => setNumber(number + 1)}
        >
            <Input
                id={id}
                inputMode="numeric"
                {...notALogin}
                {...inputProps}
                className={cn(
                    numberInputClass,
                    'w-12 text-center focus-visible:border-primary',
                )}
            />
        </Stepper>
    )
}
