import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { cn } from 'cn'
import { turnsOffClass, underlineInputClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Stepper } from '@/components/stepper'
import { Input } from '@/components/ui/input'
import { lowerLimitReason } from '@/lib/limit-reasons'
import { LOWEST_HEIGHT, parseHeight, type HeightEdit } from './legend'
import { LOCK_REASONS } from './lock-reasons'
import { MAX_HEIGHT, type Height } from './map-state'
import { heightLabel, heightRangeLabel } from './map-text'
import { notALogin } from './not-a-login'
import { pictureClass } from './panel-styles'

type HeightFieldProps = {
    /** One for each thing that's selected */
    heights: readonly Height[]
    onEdit: (edit: HeightEdit) => void
}

export function HeightField({ heights, onEdit }: HeightFieldProps) {
    const id = useId()
    const inputRef = useRef<HTMLInputElement>(null)
    // What's typed so far. Null when nothing is being typed
    const [draft, setDraft] = useState<string | null>(null)
    const isTyping = draft !== null
    const label = heightRangeLabel(heights)
    const isInfinite = heights.every((height) => height === 'infinite')

    function apply(): void {
        if (draft === null) return
        const height = parseHeight(draft)
        setDraft(null)
        if (height !== null) onEdit({ to: height })
    }

    // Stamp and Draw paint as soon as the map is pressed, which is before the press takes focus from
    // this field. So a press anywhere else leaves the field first, and paints with what was typed
    useEffect(() => {
        if (!isTyping) return
        function leave({ target }: PointerEvent): void {
            if (target !== inputRef.current) {
                flushSync(() => inputRef.current?.blur())
            }
        }
        // On the window, so it comes before the phone layout's drawer, which would close
        function undo(event: KeyboardEvent): void {
            if (event.key !== 'Escape') return
            event.preventDefault()
            setDraft(null)
        }
        document.addEventListener('pointerdown', leave, true)
        window.addEventListener('keydown', undo, true)
        return () => {
            document.removeEventListener('pointerdown', leave, true)
            window.removeEventListener('keydown', undo, true)
        }
    }, [isTyping])

    function raiseLockedReason(): string | undefined {
        if (isInfinite) return LOCK_REASONS.alreadyInfinite
        const cantRise = heights.every(
            (height) => height === MAX_HEIGHT || height === 'infinite',
        )
        return cantRise ? LOCK_REASONS.highestNumber : undefined
    }

    return (
        // The site's − and + buttons, a little smaller so the whole row fits the panel
        <div className="[&_button]:size-7">
            <Stepper
                label="Height"
                labelFor={id}
                decreaseLabel="Lower height"
                increaseLabel="Raise height"
                decreaseLockedReason={
                    heights.every((height) => height === LOWEST_HEIGHT)
                        ? lowerLimitReason(heightLabel(LOWEST_HEIGHT))
                        : undefined
                }
                increaseLockedReason={raiseLockedReason()}
                onDecrease={() => onEdit({ by: -1 })}
                onIncrease={() => onEdit({ by: 1 })}
                after={
                    <Hint label="Infinite height">
                        <button
                            type="button"
                            aria-label="Infinite height"
                            aria-pressed={isInfinite}
                            data-state={isInfinite ? 'on' : 'off'}
                            onClick={() =>
                                onEdit(
                                    isInfinite
                                        ? { by: -1 }
                                        : { to: 'infinite' },
                                )
                            }
                            className={cn(
                                pictureClass,
                                turnsOffClass,
                                // The same ∞ as in the field beside it
                                '-ml-1.5 font-heading text-lg font-semibold',
                            )}
                        >
                            {heightLabel('infinite')}
                        </button>
                    </Hint>
                }
            >
                <Input
                    ref={inputRef}
                    id={id}
                    value={draft ?? label}
                    inputMode="decimal"
                    {...notALogin}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={apply}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') apply()
                    }}
                    className={cn(
                        underlineInputClass,
                        'h-7 w-11 py-0 text-center font-heading text-lg font-semibold md:text-lg',
                        // A range, like "10–99"
                        label.length > 3 && 'text-sm md:text-sm',
                    )}
                />
            </Stepper>
        </div>
    )
}
