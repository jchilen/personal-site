import type { ComponentType } from 'react'
import {
    IconChevronDown,
    IconChevronLeft,
    IconChevronRight,
    IconChevronsDown,
    IconChevronsLeft,
    IconChevronsRight,
    IconChevronsUp,
    IconChevronUp,
    IconFocusCentered,
    IconMinus,
    IconPlus,
} from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass, lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Button } from '@/components/ui/button'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import { lowerLimitReason, upperLimitReason } from '@/lib/limit-reasons'
import { ActionMenu } from './action-menu'
import { atSideReason, LOCK_REASONS } from './lock-reasons'
import { IconButton } from './toolbar-parts'
import { useViewport } from './use-viewport'
import {
    MAX_ZOOM,
    minZoom,
    sidesInView,
    zoomLabel,
    type MapSide,
} from './viewport'
import type { Viewport } from './viewport-store'

const PRESETS = [0.5, 1, 2]

type ViewControlsProps = {
    viewport: Viewport
    hasMap: boolean
}

type PadButton = {
    label: string
    icon: ComponentType
    /** Its place in the pad's 5 × 5 cross */
    place: string
    side: MapSide
    /** At the end of the cross, so it's shaped like an arrow */
    pointsOut?: boolean
    onClick: (viewport: Viewport) => void
}

// Outside in, from the top
const PAD_BUTTONS: PadButton[] = [
    {
        label: 'Go to the top edge',
        icon: IconChevronsUp,
        place: 'col-start-3 row-start-1',
        side: 'top',
        pointsOut: true,
        onClick: (viewport) => viewport.goToSide('top'),
    },
    {
        label: 'Move up',
        icon: IconChevronUp,
        place: 'col-start-3 row-start-2',
        side: 'top',
        onClick: (viewport) => viewport.panByViews(0, -0.5),
    },
    {
        label: 'Go to the left edge',
        icon: IconChevronsLeft,
        place: 'col-start-1 row-start-3',
        side: 'left',
        pointsOut: true,
        onClick: (viewport) => viewport.goToSide('left'),
    },
    {
        label: 'Move left',
        icon: IconChevronLeft,
        place: 'col-start-2 row-start-3',
        side: 'left',
        onClick: (viewport) => viewport.panByViews(-0.5, 0),
    },
    {
        label: 'Move right',
        icon: IconChevronRight,
        place: 'col-start-4 row-start-3',
        side: 'right',
        onClick: (viewport) => viewport.panByViews(0.5, 0),
    },
    {
        label: 'Go to the right edge',
        icon: IconChevronsRight,
        place: 'col-start-5 row-start-3',
        side: 'right',
        pointsOut: true,
        onClick: (viewport) => viewport.goToSide('right'),
    },
    {
        label: 'Move down',
        icon: IconChevronDown,
        place: 'col-start-3 row-start-4',
        side: 'bottom',
        onClick: (viewport) => viewport.panByViews(0, 0.5),
    },
    {
        label: 'Go to the bottom edge',
        icon: IconChevronsDown,
        place: 'col-start-3 row-start-5',
        side: 'bottom',
        pointsOut: true,
        onClick: (viewport) => viewport.goToSide('bottom'),
    },
]

type Points = readonly (readonly [number, number])[]

// In percent of the button, so one outline fits every size
const SQUARE: Points = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
]
const ARROWS: Record<MapSide, Points> = {
    top: [
        [50, 0],
        [100, 38],
        [100, 100],
        [0, 100],
        [0, 38],
    ],
    right: [
        [100, 50],
        [62, 100],
        [0, 100],
        [0, 0],
        [62, 0],
    ],
    bottom: [
        [50, 100],
        [0, 62],
        [0, 0],
        [100, 0],
        [100, 62],
    ],
    left: [
        [0, 50],
        [38, 0],
        [100, 0],
        [100, 100],
        [38, 100],
    ],
}

type PadShapeProps = {
    label: string
    icon: ComponentType<{ className?: string }>
    points: Points
    lockedReason?: string
    phoneLayout: boolean
    onClick: () => void
}

/** A button in any shape. A border and focus ring can only be rectangles, so its outline is drawn */
function PadShape({
    label,
    icon: Icon,
    points,
    lockedReason,
    phoneLayout,
    onClick,
}: PadShapeProps) {
    const isLocked = lockedReason !== undefined
    const corners = points.map(([x, y]) => `${x}% ${y}%`).join(', ')
    return (
        <Hint label={lockedReason ?? label}>
            <button
                type="button"
                aria-label={label}
                aria-disabled={isLocked}
                onClick={() => {
                    if (!isLocked) onClick()
                }}
                style={{ clipPath: `polygon(${corners})` }}
                className={cn(
                    'group/pad relative flex size-6.5 items-center justify-center outline-none short-desktop:size-6',
                    phoneLayout && 'size-9',
                    isLocked
                        ? lockedClass
                        : 'hover:text-primary focus-visible:text-primary',
                )}
            >
                <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute inset-0 size-full"
                >
                    {/* The button's shape cuts off the outer half of the line */}
                    <polygon
                        points={points.map((point) => point.join()).join(' ')}
                        fill="none"
                        strokeWidth={2.5}
                        vectorEffect="non-scaling-stroke"
                        className={cn(
                            'stroke-border transition-colors group-focus-visible/pad:stroke-ring group-focus-visible/pad:stroke-[5]',
                            !isLocked && 'group-hover/pad:stroke-primary',
                        )}
                    />
                </svg>
                <Icon className={phoneLayout ? 'size-4' : 'size-3.5'} />
            </button>
        </Hint>
    )
}

type SideButtonProps = Omit<PadShapeProps, 'lockedReason'> &
    ViewControlsProps & { side: MapSide }

/** Renders again only when its side comes into view or leaves it, not all through a pan */
function SideButton({ side, viewport, hasMap, ...shape }: SideButtonProps) {
    const isInView = useViewport(
        viewport,
        ({ view, map, visible }) => sidesInView(view, map, visible)[side],
    )
    const sideReason = isInView ? atSideReason(side) : undefined
    return (
        <PadShape
            {...shape}
            lockedReason={hasMap ? sideReason : LOCK_REASONS.noMap}
        />
    )
}

/** Moves around the map without dragging. Buttons lock once there's no more map that way */
export function PanPad({
    viewport,
    hasMap,
    phoneLayout = false,
}: ViewControlsProps & { phoneLayout?: boolean }) {
    return (
        <div
            role="group"
            aria-label="Move the map"
            className={cn(
                'grid w-fit grid-cols-5 grid-rows-5',
                phoneLayout ? 'gap-1' : 'gap-0.5 short-desktop:gap-px',
            )}
        >
            {PAD_BUTTONS.map(
                ({ label, icon, place, side, pointsOut, onClick }) => (
                    <div key={label} className={place}>
                        <SideButton
                            label={label}
                            icon={icon}
                            points={pointsOut ? ARROWS[side] : SQUARE}
                            phoneLayout={phoneLayout}
                            side={side}
                            viewport={viewport}
                            hasMap={hasMap}
                            onClick={() => onClick(viewport)}
                        />
                    </div>
                ),
            )}
            <div className="col-start-3 row-start-3">
                <PadShape
                    label="Fit the whole map"
                    icon={IconFocusCentered}
                    points={SQUARE}
                    phoneLayout={phoneLayout}
                    lockedReason={hasMap ? undefined : LOCK_REASONS.noMap}
                    onClick={() => viewport.fit()}
                />
            </div>
        </div>
    )
}

function ZoomStepButton({
    direction,
    viewport,
    hasMap,
    className,
}: ViewControlsProps & { direction: 'in' | 'out'; className?: string }) {
    const zoomIn = direction === 'in'
    const atLimit = useViewport(viewport, ({ view, map, visible }) =>
        zoomIn
            ? view.zoom >= MAX_ZOOM
            : view.zoom <= minZoom(map, visible) + 1e-6,
    )
    const lowest = useViewport(viewport, ({ map, visible }) =>
        Math.round(minZoom(map, visible) * 100),
    )
    const limitReason = zoomIn
        ? `${upperLimitReason(MAX_ZOOM * 100)}%`
        : `${lowerLimitReason(lowest)}%`
    const reachedReason = atLimit ? limitReason : undefined
    return (
        <IconButton
            label={zoomIn ? 'Zoom in' : 'Zoom out'}
            icon={zoomIn ? IconPlus : IconMinus}
            lockedReason={hasMap ? reachedReason : LOCK_REASONS.noMap}
            className={className}
            onClick={() => viewport.step(direction)}
        />
    )
}

/** The zoom level between − and +. Clicking it lists the usual levels */
export function ZoomControls({ viewport, hasMap }: ViewControlsProps) {
    const zoom = useViewport(viewport, ({ view }) => zoomLabel(view.zoom))
    return (
        <div className="flex items-center gap-1">
            <ZoomStepButton
                direction="out"
                viewport={viewport}
                hasMap={hasMap}
                className="size-7.5"
            />
            {hasMap ? (
                <ActionMenu
                    sections={[
                        {
                            actions: [
                                {
                                    label: 'Fit',
                                    onSelect: () => viewport.fit(),
                                },
                                ...PRESETS.map((preset) => ({
                                    label: zoomLabel(preset),
                                    onSelect: () => viewport.zoomTo(preset),
                                })),
                            ],
                        },
                    ]}
                >
                    <ZoomReadout zoom={zoom} className="h-7.5" />
                </ActionMenu>
            ) : (
                <Hint label={LOCK_REASONS.noMap}>
                    <ZoomReadout zoom="100%" locked className="h-7.5" />
                </Hint>
            )}
            <ZoomStepButton
                direction="in"
                viewport={viewport}
                hasMap={hasMap}
                className="size-7.5"
            />
        </div>
    )
}

type ZoomReadoutProps = React.ComponentProps<typeof Button> & {
    zoom: string
    locked?: boolean
}

function ZoomReadout({
    zoom,
    locked = false,
    className,
    ...props
}: ZoomReadoutProps) {
    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${zoom}, zoom`}
            aria-disabled={locked}
            {...props}
            className={cn(
                'w-20 tabular-nums',
                locked && lockedButtonClass,
                className,
            )}
        >
            {zoom}
            <IconChevronDown data-icon="inline-end" />
        </Button>
    )
}

/** The phone layout's zoom button, which opens every zoom and pan control */
export function ZoomPopover({ viewport, hasMap }: ViewControlsProps) {
    const zoom = useViewport(viewport, ({ view }) => zoomLabel(view.zoom))
    const sizeClass =
        'h-11 max-[359px]:h-9 max-[359px]:w-18 sideways:h-9 max-md:sideways:w-16 max-md:sideways:px-2'
    if (!hasMap) {
        return (
            <Hint label={LOCK_REASONS.noMap}>
                <ZoomReadout zoom="100%" locked className={sizeClass} />
            </Hint>
        )
    }
    return (
        <Popover>
            <PopoverTrigger asChild>
                <ZoomReadout zoom={zoom} className={sizeClass} />
            </PopoverTrigger>
            <PopoverContent
                side="top"
                align="end"
                aria-label="Zoom and move"
                // Sideways, a small phone is shorter than this
                className={cn(
                    'max-h-(--radix-popover-content-available-height) w-fit items-center overflow-y-auto',
                    reducedMotionClass,
                )}
            >
                <div className="flex gap-1">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => viewport.fit()}
                    >
                        Fit
                    </Button>
                    {PRESETS.map((preset) => (
                        <Button
                            key={preset}
                            type="button"
                            variant="outline"
                            size="sm"
                            className="px-3"
                            onClick={() => viewport.zoomTo(preset)}
                        >
                            {zoomLabel(preset)}
                        </Button>
                    ))}
                </div>
                <PanPad viewport={viewport} hasMap phoneLayout />
                <div className="flex gap-1">
                    <ZoomStepButton
                        direction="out"
                        viewport={viewport}
                        hasMap
                    />
                    <ZoomStepButton direction="in" viewport={viewport} hasMap />
                </div>
            </PopoverContent>
        </Popover>
    )
}
