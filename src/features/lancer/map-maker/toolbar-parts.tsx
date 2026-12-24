import type { ComponentType } from 'react'
import {
    IconArrowBackUp,
    IconArrowForwardUp,
    IconBrush,
    IconCrosshair,
    IconEraser,
    IconPointer,
    IconStack2,
} from '@tabler/icons-react'
import { cn } from 'cn'
import {
    choiceItemClass,
    lockedButtonClass,
    lockedClass,
} from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Button } from '@/components/ui/button'
import { LOCK_REASONS } from './lock-reasons'
import type { GridSize } from './map-state'
import { exportSizeLabel, mapSizeLabel } from './map-text'

type IconButtonProps = {
    label: string
    icon: ComponentType
    lockedReason?: string
    onClick: () => void
    variant?: 'outline' | 'framed' | 'ghost'
}

/** An icon-only toolbar button, with its name as a tooltip */
export function IconButton({
    label,
    icon: Icon,
    lockedReason,
    onClick,
    variant = 'outline',
}: IconButtonProps) {
    return (
        <Hint label={lockedReason ?? label}>
            <Button
                type="button"
                variant={variant}
                size="icon-sm"
                aria-label={label}
                aria-disabled={lockedReason !== undefined}
                onClick={() => {
                    if (!lockedReason) onClick()
                }}
                className={cn(lockedReason && lockedButtonClass)}
            >
                <Icon />
            </Button>
        </Hint>
    )
}

export type HistoryControls = {
    canUndo: boolean
    canRedo: boolean
    onUndo: () => void
    onRedo: () => void
}

export function UndoRedo({
    hasMap,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
}: HistoryControls & { hasMap: boolean }) {
    const undoReason = canUndo ? undefined : LOCK_REASONS.nothingToUndo
    const redoReason = canRedo ? undefined : LOCK_REASONS.nothingToRedo
    return (
        <>
            <IconButton
                label="Undo"
                icon={IconArrowBackUp}
                lockedReason={hasMap ? undoReason : LOCK_REASONS.noMap}
                onClick={onUndo}
            />
            <IconButton
                label="Redo"
                icon={IconArrowForwardUp}
                lockedReason={hasMap ? redoReason : LOCK_REASONS.noMap}
                onClick={onRedo}
            />
        </>
    )
}

/** The map's size, always in view. It can take focus so its tooltip works from the keyboard too */
export function SizeLabel({ size }: { size: GridSize }) {
    return (
        <Hint label={`Exports at ${exportSizeLabel(size)}`}>
            <span
                tabIndex={0}
                className="flex h-9 shrink-0 items-center border border-primary px-3 font-heading text-xs font-semibold tracking-widest whitespace-nowrap text-primary uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring/30 max-[359px]:px-2 max-[359px]:tracking-normal max-sm:px-2.5 max-sm:text-[11px]"
            >
                {mapSizeLabel(size)}
            </span>
        </Hint>
    )
}

const TOOLS = [
    { label: 'Stamp', icon: IconStack2 },
    { label: 'Draw', icon: IconBrush },
    { label: 'Select', icon: IconPointer },
    { label: 'Erase', icon: IconEraser },
    { label: 'Guide', icon: IconCrosshair },
]

type ToolButtonsProps = {
    lockedReason?: string
    /** Icons with their names as tooltips, and bigger on most phones, for fingers */
    phoneLayout?: boolean
}

export function ToolButtons({
    lockedReason,
    phoneLayout = false,
}: ToolButtonsProps) {
    return (
        <div
            role="group"
            aria-label="Tools"
            className="flex shrink-0 items-center gap-2 max-sm:gap-1.5"
        >
            {TOOLS.map(({ label, icon: Icon }) => (
                <Hint
                    key={label}
                    label={phoneLayout ? label : (lockedReason ?? null)}
                    reason={phoneLayout ? lockedReason : undefined}
                >
                    <button
                        type="button"
                        aria-label={phoneLayout ? label : undefined}
                        aria-disabled={lockedReason !== undefined}
                        className={cn(
                            choiceItemClass,
                            'flex h-9 items-center justify-center gap-1.5 px-3 font-heading text-[11px] font-medium tracking-widest uppercase outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30',
                            phoneLayout && 'size-11 px-0 max-[359px]:size-9',
                            lockedReason && lockedClass,
                        )}
                    >
                        <Icon className="size-4 stroke-[1.5]" />
                        {!phoneLayout && label}
                    </button>
                </Hint>
            ))}
        </div>
    )
}
