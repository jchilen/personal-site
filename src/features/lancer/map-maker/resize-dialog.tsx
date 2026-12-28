import { useId, useMemo, useRef, useState } from 'react'
import { IconChevronDown } from '@tabler/icons-react'
import { cn } from 'cn'
import { Input as NumberInput, NumberField } from 'react-aria-components'
import { Choice } from '@/components/choice'
import { lockedButtonClass, numberInputClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Stepper } from '@/components/stepper'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { scrollBehavior } from '@/lib/motion'
import type { ResizeChange, ShiftDirection } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import { LOCK_REASONS, mapFullReason, mapSmallestReason } from './lock-reasons'
import { gridFor, type MapContent } from './map-state'
import {
    EXPORT_TILE_SIZE,
    exportSizeLabel,
    losingTiles,
    mapSizeLabel,
} from './map-text'
import { ResizePicture } from './resize-picture'
import {
    previewResize,
    RESIZE_SIDES,
    sideLimits,
    type ResizeSide,
} from './resize-preview'

const SHIFT_OPTIONS: [ShiftDirection, string][] = [
    ['left', 'Left'],
    ['right', 'Right'],
]

const NO_CHANGE: ResizeChange = { top: 0, right: 0, bottom: 0, left: 0 }

type ResizeFormProps = {
    doc: MapContent
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
    onResize: (change: ResizeChange) => void
}

export function ResizeDialog({
    open,
    onClose,
    onCloseAutoFocus,
    ...form
}: ResizeFormProps & {
    open: boolean
    onClose: () => void
    /** Puts focus back where it belongs, once the dialog is gone */
    onCloseAutoFocus: (event: Event) => void
}) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    reducedMotionClass,
                    // Held by its top edge, so nothing moves out from under the pointer when it
                    // gets taller. That's about where it would be centered at its tallest
                    'top-(--top) max-h-[calc(100dvh-var(--top)-1rem)] translate-y-0 overflow-y-auto [--top:max(1rem,50dvh-28rem)] sm:max-w-[min(48rem,100%-2rem)] lg:max-w-[min(72rem,100%-2rem)] lg:[--top:max(1rem,50dvh-24.5rem)]',
                    // Tabbing scrolls each control clear of the pinned button
                    'scroll-pb-46 lg:scroll-pb-0',
                    // Scroll anchoring would follow the shapes in the preview, and move the boxes
                    '[overflow-anchor:none]',
                    // A scrollbar that shows up would narrow the preview and move the boxes
                    '[scrollbar-gutter:stable] gap-4 sm:gap-6',
                )}
            >
                <DialogHeader>
                    <DialogTitle>Resize</DialogTitle>
                    <DialogDescription>
                        Positive numbers add rows or columns. Negative numbers
                        remove them.
                    </DialogDescription>
                </DialogHeader>
                <ResizeForm {...form} />
            </DialogContent>
        </Dialog>
    )
}

function ResizeForm({ doc, objects, areas, onResize }: ResizeFormProps) {
    const [change, setChange] = useState(NO_CHANGE)
    const grid = gridFor(doc.grid)
    const needsShift = grid.needsShift(change.top)
    // Square maps never do
    const canShift = grid.needsShift(1)
    const preview = useMemo(
        () => previewResize(doc, { objects, areas }, change),
        [doc, objects, areas, change],
    )
    const { size, losing, columnToAdd } = preview
    const losingCount = losing.objects.length + losing.areas.length

    function lockReason(): string | null {
        if (RESIZE_SIDES.every((side) => change[side] === 0)) {
            return LOCK_REASONS.nothingToResize
        }
        return needsShift && !change.shift ? LOCK_REASONS.noShift : null
    }
    const lockedReason = lockReason()
    const shiftRef = useRef<HTMLDivElement>(null)

    function goToShift(): void {
        const slot = shiftRef.current
        slot?.querySelector('button')?.focus({ preventScroll: true })
        slot?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
    }

    function changeSide(side: ResizeSide, value: number): void {
        setChange((last) => ({ ...last, [side]: value }))
    }

    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    // The current map's shape, so it fills the width. It stays the same as the numbers change, so the
    // boxes never move. Very long or tall maps get a more ordinary shape with room around them
    const aspectRatio = Math.min(Math.max(width / height, 1), 1.6)

    return (
        // min-w-0 keeps a line that can't wrap from widening the preview
        <div className="flex min-w-0 flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-8">
            <div className="grid grid-cols-2 content-start items-center justify-items-center gap-x-3 gap-y-3 [grid-template-areas:'picture_picture'_'top_bottom'_'left_right'] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5 sm:gap-y-4 sm:[grid-template-areas:'._top_.'_'left_picture_right'_'._bottom_.'] lg:gap-y-3">
                <div
                    style={{ aspectRatio }}
                    className="relative w-full [grid-area:picture] lg:h-[clamp(12rem,100dvh-16.5rem,34rem)] sideways:h-40"
                >
                    <ResizePicture
                        map={doc}
                        objects={objects}
                        preview={preview}
                    />
                </div>
                {RESIZE_SIDES.map((side) => (
                    <SideField
                        key={side}
                        side={side}
                        value={change[side]}
                        {...sideLimits(doc.grid, change, side)}
                        onChange={(value) => changeSide(side, value)}
                    />
                ))}
            </div>
            {/* Everything here keeps its place, whatever comes and goes */}
            <div className="contents lg:flex lg:flex-col">
                <p className="text-muted-foreground lg:mt-1">
                    Export size: {exportSizeLabel(size)}
                </p>
                {canShift && (
                    <Collapsible
                        ref={shiftRef}
                        open={needsShift}
                        // Its space is always there. The margin is what the pinned area can grow by
                        className="mb-11 min-h-28 sm:mb-1 lg:mt-5 lg:mb-0"
                    >
                        <CollapsibleContent className={fadeClass}>
                            <div className="flex flex-col gap-2">
                                <Choice
                                    label="Shift existing map"
                                    value={change.shift ?? null}
                                    options={SHIFT_OPTIONS}
                                    onChange={(shift) =>
                                        setChange((last) => ({
                                            ...last,
                                            shift,
                                        }))
                                    }
                                />
                                <p className="text-muted-foreground">
                                    An odd number of top rows shifts the map
                                    half a hex.
                                </p>
                            </div>
                        </CollapsibleContent>
                    </Collapsible>
                )}
                {/* Pinned to the bottom while the rest scrolls. Its height is fixed and it grows
                    upward, over the end of the rest, so the dialog never scrolls by itself. The z-index
                    keeps it over the shift buttons, which raise themselves on focus */}
                <div className="sticky -bottom-6 z-20 -mx-6 -mb-6 flex h-30 flex-col justify-end lg:contents">
                    <div className="flex flex-col border-t bg-popover px-6 pt-3 pb-4 lg:contents">
                        <p className="lg:order-first">
                            New size: {mapSizeLabel(size)}
                        </p>
                        {/* Always here, so screen readers notice what's added to it */}
                        <div
                            role="status"
                            className="mt-1 mb-2 flex min-h-5 flex-col gap-1 lg:my-5 lg:min-h-21"
                        >
                            {/* The shift choice can be out of view here, and touch screens don't show
                                the lock reason. In the wide layout it's always in view */}
                            {lockedReason === LOCK_REASONS.noShift && (
                                <Button
                                    type="button"
                                    variant="link"
                                    onClick={goToShift}
                                    // 24px to tap, in the 20px line
                                    className="-my-0.5 h-6 justify-start gap-0.5 self-start p-0 font-sans text-sm font-normal tracking-normal text-primary normal-case lg:hidden"
                                >
                                    {LOCK_REASONS.noShift}
                                    <IconChevronDown aria-hidden="true" />
                                </Button>
                            )}
                            {losingCount > 0 && (
                                <p className="text-destructive">
                                    {losingTiles(
                                        losing.objects.length,
                                        losing.areas.length,
                                    )}
                                </p>
                            )}
                            {columnToAdd && (
                                <p>
                                    Add 1 column on the {columnToAdd} to keep
                                    the tiles the shift cuts.
                                </p>
                            )}
                        </div>
                        <Hint label={lockedReason}>
                            <Button
                                type="button"
                                // Locked, it's outlined, since the stripes don't show on solid gold
                                variant={lockedReason ? 'outline' : 'default'}
                                aria-disabled={lockedReason !== null}
                                onClick={() => {
                                    if (!lockedReason) onResize(change)
                                }}
                                className={cn(
                                    'w-full lg:mt-auto',
                                    lockedReason && lockedButtonClass,
                                )}
                            >
                                Resize
                            </Button>
                        </Hint>
                    </div>
                </div>
            </div>
        </div>
    )
}

const fadeClass = `duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in ${reducedMotionClass}`

const INLINE_LABEL = 'lg:*:flex-row lg:*:items-center lg:*:gap-3'

const SIDES: Record<ResizeSide, { label: string; className: string }> = {
    // Beside their buttons in the wide layout, which leaves the picture more height
    top: { label: 'Top', className: `[grid-area:top] ${INLINE_LABEL}` },
    bottom: {
        label: 'Bottom',
        className: `[grid-area:bottom] ${INLINE_LABEL}`,
    },
    left: { label: 'Left', className: '[grid-area:left]' },
    right: { label: 'Right', className: '[grid-area:right]' },
}

type SideFieldProps = {
    side: ResizeSide
    value: number
    min: number
    max: number
    onChange: (value: number) => void
}

function SideField({ side, value, min, max, onChange }: SideFieldProps) {
    const id = useId()
    const { label, className } = SIDES[side]

    /** The preview follows along while typing. A number past the limits waits until you're done */
    function follow(text: string): void {
        const typed = /^-?\d+$/.test(text) ? Number(text) : NaN
        if (typed >= min && typed <= max) onChange(typed)
    }

    return (
        <div className={className}>
            <Stepper
                stacked
                label={label}
                labelFor={id}
                decreaseLabel={`Decrease ${side}`}
                increaseLabel={`Increase ${side}`}
                decreaseLockedReason={
                    value <= min ? mapSmallestReason(side) : undefined
                }
                increaseLockedReason={
                    value >= max ? mapFullReason(side) : undefined
                }
                onDecrease={() => onChange(value - 1)}
                onIncrease={() => onChange(value + 1)}
            >
                <NumberField
                    id={id}
                    aria-label={label}
                    value={value}
                    minValue={min}
                    maxValue={max}
                    // An emptied box goes back to 0
                    onChange={(next) => onChange(Number.isNaN(next) ? 0 : next)}
                    // Scrolling the dialog with the pointer over a box shouldn't change it
                    isWheelDisabled
                >
                    <NumberInput
                        onInput={({ currentTarget }) =>
                            follow(currentTarget.value)
                        }
                        className={cn(
                            numberInputClass,
                            'w-10 text-center outline-none focus-visible:border-primary',
                        )}
                    />
                </NumberField>
            </Stepper>
        </div>
    )
}
