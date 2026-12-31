import { Fragment, type ComponentType, type Ref } from 'react'
import {
    IconArrowBackUp,
    IconArrowForwardUp,
    IconBrush,
    IconCrosshair,
    IconEraser,
    IconPointer,
    IconStack2,
} from '@tabler/icons-react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import {
    choiceItemClass,
    lockedButtonClass,
    lockedClass,
    turnsOffClass,
} from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Button } from '@/components/ui/button'
import { shortcutLabel } from './input-mapping'
import { LOCK_REASONS } from './lock-reasons'
import type { GridSize } from './map-state'
import { exportSizeLabel, footprintLabel, mapSizeLabel } from './map-text'
import { FootprintIcon } from './swatches'
import { ERASER_SIZES } from './tools'
import type { MapEditor } from './use-map-editor'
import { zoneLook } from './zones'

type IconButtonProps = {
    ref?: Ref<HTMLButtonElement>
    label: string
    icon: ComponentType
    /** The tooltip, if it says more than the name */
    hint?: string
    lockedReason?: string
    onClick: () => void
    variant?: 'outline' | 'framed' | 'ghost'
    className?: string
}

/** An icon-only toolbar button, with its name as a tooltip */
export function IconButton({
    ref,
    label,
    icon: Icon,
    hint = label,
    lockedReason,
    onClick,
    variant = 'outline',
    className,
}: IconButtonProps) {
    return (
        <Hint label={lockedReason ?? hint}>
            <Button
                ref={ref}
                type="button"
                variant={variant}
                size="icon-sm"
                aria-label={label}
                aria-disabled={lockedReason !== undefined}
                onClick={() => {
                    if (!lockedReason) onClick()
                }}
                className={cn(className, lockedReason && lockedButtonClass)}
            >
                <Icon />
            </Button>
        </Hint>
    )
}

export function Divider({ className }: { className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn('mx-1 h-6 w-px shrink-0 bg-border', className)}
        />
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
                hint={`Undo (${shortcutLabel('Z')})`}
                lockedReason={hasMap ? undoReason : LOCK_REASONS.noMap}
                onClick={onUndo}
            />
            <IconButton
                label="Redo"
                icon={IconArrowForwardUp}
                hint={`Redo (${shortcutLabel('Shift', 'Z')})`}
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
                className="flex h-9 shrink-0 items-center border border-primary px-3 font-heading text-xs font-semibold tracking-widest whitespace-nowrap text-primary uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring/30 max-[359px]:px-2 max-[359px]:tracking-normal max-sm:px-2.5 max-sm:text-[11px] max-md:sideways:px-1.5 max-md:sideways:text-[10px] max-md:sideways:tracking-normal"
            >
                {mapSizeLabel(size)}
            </span>
        </Hint>
    )
}

const TOOLS = [
    {
        tool: 'stamp',
        label: 'Stamp',
        icon: IconStack2,
        does: 'Place one footprint per click',
    },
    {
        tool: 'draw',
        label: 'Draw',
        icon: IconBrush,
        does: 'Paint while you drag',
    },
    {
        tool: 'select',
        label: 'Select',
        icon: IconPointer,
        does: 'Select, edit, and move things on the map',
    },
    {
        tool: 'erase',
        label: 'Erase',
        icon: IconEraser,
        does: 'Remove tiles while you drag',
    },
] as const

type ToolButtonProps = {
    label: string
    icon: ComponentType<{ className?: string }>
    pressed: boolean
    /** Clicking it again turns it off, unlike a tool */
    turnsOff?: boolean
    /** What it does, as the tooltip when the button shows its name */
    does: string
    /** What it does right now, when that's different */
    hint?: string
    lockedReason?: string
    phoneLayout: boolean
    onClick: () => void
}

function ToolButton({
    label,
    icon: Icon,
    pressed,
    turnsOff = false,
    does,
    hint,
    lockedReason,
    phoneLayout,
    onClick,
}: ToolButtonProps) {
    return (
        <Hint
            label={
                phoneLayout ? (hint ?? label) : (lockedReason ?? hint ?? does)
            }
            reason={phoneLayout ? lockedReason : undefined}
        >
            <button
                type="button"
                aria-label={phoneLayout ? label : undefined}
                aria-pressed={pressed}
                aria-disabled={lockedReason !== undefined}
                data-state={pressed ? 'on' : 'off'}
                onClick={() => {
                    if (!lockedReason) onClick()
                }}
                className={cn(
                    choiceItemClass,
                    'flex h-9 items-center justify-center gap-1.5 px-3 font-heading text-[11px] font-medium tracking-widest uppercase outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 tight-desktop:px-2.5',
                    phoneLayout &&
                        'size-11 px-0 max-[359px]:size-9 sideways:size-9',
                    turnsOff && turnsOffClass,
                    lockedReason && lockedClass,
                )}
            >
                <Icon className="size-4 stroke-[1.5]" />
                {!phoneLayout && label}
            </button>
        </Hint>
    )
}

type ToolButtonsProps = {
    editor: MapEditor
    lockedReason?: string
    /** Icons with their names as tooltips, and bigger on most phones, for fingers */
    phoneLayout?: boolean
}

export function ToolButtons({
    editor,
    lockedReason,
    phoneLayout = false,
}: ToolButtonsProps) {
    const { tool: current, brush, guide, placing } = editor
    const isOpen = lockedReason === undefined
    // The eraser only clears the brush's own zone type, which isn't obvious
    const eraseHint =
        brush?.layer === 'zone'
            ? `Erase ${zoneLook(brush.zone).label} only`
            : undefined
    return (
        <div
            role="group"
            aria-label="Tools"
            className="flex shrink-0 items-center gap-2 max-sm:gap-1.5 tight-desktop:gap-1.5 max-md:sideways:gap-1"
        >
            {TOOLS.map(({ tool, label, icon, does }) => {
                const pressed = isOpen && !placing && tool === current
                return (
                    <Fragment key={tool}>
                        <ToolButton
                            label={label}
                            icon={icon}
                            pressed={pressed}
                            does={does}
                            hint={tool === 'erase' ? eraseHint : undefined}
                            lockedReason={lockedReason}
                            phoneLayout={phoneLayout}
                            onClick={() => editor.pickTool(tool)}
                        />
                        {tool === 'erase' && pressed && !phoneLayout && (
                            <EraserSizes editor={editor} />
                        )}
                    </Fragment>
                )
            })}
            {/* A switch, not one of the tools. Narrower than the other dividers, so the row still fits */}
            <Divider className="-mx-0.75" />
            <ToolButton
                label="Guide"
                icon={IconCrosshair}
                pressed={guide !== null || placing !== null}
                turnsOff
                does="Place a crosshair that snaps in place"
                hint={guide ? 'Remove guide' : undefined}
                lockedReason={lockedReason}
                phoneLayout={phoneLayout}
                onClick={editor.toggleGuide}
            />
        </div>
    )
}

export function EraserSizes({
    editor: { gridKind, eraserSize, setEraserSize },
    phoneLayout = false,
}: {
    editor: MapEditor
    phoneLayout?: boolean
}) {
    if (!gridKind) return null
    return (
        <ToggleGroup.Root
            type="single"
            aria-label="Eraser size"
            value={String(eraserSize)}
            onValueChange={(value) => {
                const size = ERASER_SIZES.find((size) => String(size) === value)
                if (size) setEraserSize(size)
            }}
            className={cn('flex gap-1', phoneLayout && 'gap-1.5')}
        >
            {ERASER_SIZES.map((size) => {
                const label = `Erase ${footprintLabel(gridKind, size)}`
                return (
                    <Hint key={size} label={label}>
                        <ToggleGroup.Item
                            value={String(size)}
                            aria-label={label}
                            className={cn(
                                // Quieter than a tool's gold brackets, so Erase stays the obvious one
                                'flex size-9 items-center justify-center border border-transparent text-muted-foreground outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 data-[state=on]:border-foreground/40 data-[state=on]:bg-muted data-[state=on]:text-foreground',
                                phoneLayout && 'size-11',
                            )}
                        >
                            <FootprintIcon kind={gridKind} size={size} />
                        </ToggleGroup.Item>
                    </Hint>
                )
            })}
        </ToggleGroup.Root>
    )
}
