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
import { lockedButtonClass } from '@/components/field-styles'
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
    onClick: (viewport: Viewport) => void
}

// Outside in, from the top
const PAD_BUTTONS: PadButton[] = [
    {
        label: 'Go to the top edge',
        icon: IconChevronsUp,
        place: 'col-start-3 row-start-1',
        side: 'top',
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
        onClick: (viewport) => viewport.goToSide('bottom'),
    },
]

/** Moves around the map without dragging. Buttons lock once there's no more map that way */
export function PanPad({ viewport, hasMap }: ViewControlsProps) {
    const { view, map, visible } = useViewport(viewport, (state) => state)
    const inView = sidesInView(view, map, visible)

    function lockedReason(side: MapSide): string | undefined {
        if (!hasMap) return LOCK_REASONS.noMap
        return inView[side] ? atSideReason(side) : undefined
    }

    return (
        <div
            role="group"
            aria-label="Move the map"
            className="grid w-fit grid-cols-5 grid-rows-5"
        >
            {PAD_BUTTONS.map(({ label, icon, place, side, onClick }) => (
                <div key={label} className={place}>
                    <IconButton
                        label={label}
                        icon={icon}
                        variant="ghost"
                        lockedReason={lockedReason(side)}
                        onClick={() => onClick(viewport)}
                    />
                </div>
            ))}
            <div className="col-start-3 row-start-3">
                <IconButton
                    label="Fit the whole map"
                    icon={IconFocusCentered}
                    variant="ghost"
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
}: ViewControlsProps & { direction: 'in' | 'out' }) {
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
            />
            {hasMap ? (
                <ActionMenu
                    actions={[
                        { label: 'Fit', onSelect: () => viewport.fit() },
                        ...PRESETS.map((preset) => ({
                            label: zoomLabel(preset),
                            onSelect: () => viewport.zoomTo(preset),
                        })),
                    ]}
                >
                    <ZoomReadout zoom={zoom} />
                </ActionMenu>
            ) : (
                <Hint label={LOCK_REASONS.noMap}>
                    <ZoomReadout zoom="100%" locked />
                </Hint>
            )}
            <ZoomStepButton
                direction="in"
                viewport={viewport}
                hasMap={hasMap}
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
    const sizeClass = 'h-11 max-[359px]:h-9 max-[359px]:w-18'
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
                className={cn('w-fit items-center', reducedMotionClass)}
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
                <PanPad viewport={viewport} hasMap />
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
