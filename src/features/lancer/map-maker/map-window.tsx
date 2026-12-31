import { useId, useRef, useState } from 'react'
import { IconChevronDown } from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { SectionTitle } from '@/components/section-title'
import { Button } from '@/components/ui/button'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import { useMediaQuery } from '@/hooks/use-media-query'
import { splitCheckered } from './checkered'
import { LOCK_REASONS } from './lock-reasons'
import { DEFAULT_MAP_COLORS, sameMapColors, type MapContent } from './map-state'
import { exportSizeLabel, mapSizeWords } from './map-text'
import { DESKTOP_QUERY } from './screen-sizes'
import { ColorField } from './type-fields'
import { useEyedropper } from './use-eyedropper'
import type { MapEditor } from './use-map-editor'

type MapWindowProps = {
    map: Pick<MapContent, 'grid' | 'colors'>
    editor: MapEditor
    /** Runs once the window has closed and focus is back on its button, so a dialog can return it there */
    onResize: () => void
}

/** The map's size and colors, always in view, and the window that changes them */
export function MapWindow({
    map: { grid, colors },
    editor,
    onResize,
}: MapWindowProps) {
    const titleId = useId()
    const [isOpen, setIsOpen] = useState(false)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const pickedResize = useRef(false)
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const { eyedropper } = editor
    const isPickingColor = useEyedropper(eyedropper)
    const lockedReason = sameMapColors(colors, DEFAULT_MAP_COLORS)
        ? LOCK_REASONS.defaultMapColors
        : undefined
    const [size, kind] = mapSizeWords(grid)
    const fullLabel = `${size} ${kind}, colors and size`

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <Hint label={fullLabel}>
                <PopoverTrigger asChild>
                    <button
                        ref={triggerRef}
                        type="button"
                        aria-label={fullLabel}
                        className="flex h-9 shrink-0 items-center gap-2 border border-primary px-3 font-heading text-xs font-semibold tracking-widest whitespace-nowrap text-primary uppercase outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/30 max-sm:px-2.5 max-sm:text-[11px] max-md:sideways:px-1.5 max-md:sideways:text-[10px] max-md:sideways:tracking-normal"
                    >
                        <span
                            data-testid="map-swatch"
                            className="size-4 shrink-0 border border-muted-foreground"
                            style={splitCheckered(
                                colors.background,
                                colors.grid,
                            )}
                        />
                        <span>
                            {size}
                            {/* Left out where the toolbar has no room for it */}
                            <span className="max-[390px]:hidden min-[1200px]:max-[1400px]:hidden max-md:sideways:hidden">
                                {' '}
                                {kind}
                            </span>
                        </span>
                        <IconChevronDown className="size-3.5 shrink-0" />
                    </button>
                </PopoverTrigger>
            </Hint>
            <PopoverContent
                align="start"
                aria-labelledby={titleId}
                collisionPadding={8}
                onInteractOutside={(event) => {
                    if (eyedropper.keepsOpen(event.target))
                        event.preventDefault()
                }}
                onCloseAutoFocus={(event) => {
                    if (!pickedResize.current) return
                    pickedResize.current = false
                    event.preventDefault()
                    triggerRef.current?.focus()
                    onResize()
                }}
                className={cn(
                    // Sideways phones can be shorter than this
                    'max-h-(--radix-popover-content-available-height) w-72 overflow-y-auto *:shrink-0',
                    reducedMotionClass,
                    // Out of the way of the map, like the picker
                    isPickingColor && !isDesktop && 'hidden',
                )}
            >
                <SectionTitle id={titleId} hasMarker={false}>
                    Map
                </SectionTitle>
                <p className="text-muted-foreground">
                    Exports at {exportSizeLabel(grid)}
                </p>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        pickedResize.current = true
                        setIsOpen(false)
                    }}
                >
                    Resize
                </Button>
                <ColorField
                    label="Background"
                    layer="map"
                    side="right"
                    eyedropper={eyedropper}
                    colors={[colors.background]}
                    onChange={(change, run) =>
                        editor.editMapColor('background', change, run)
                    }
                />
                <ColorField
                    label="Grid"
                    layer="map"
                    side="right"
                    eyedropper={eyedropper}
                    colors={[colors.grid]}
                    onChange={(change, run) =>
                        editor.editMapColor('grid', change, run)
                    }
                />
                <Hint label={lockedReason ?? null}>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-disabled={lockedReason !== undefined}
                        onClick={() => {
                            if (!lockedReason) editor.resetMapColors()
                        }}
                        className={cn(lockedReason && lockedButtonClass)}
                    >
                        Reset to default
                    </Button>
                </Hint>
            </PopoverContent>
        </Popover>
    )
}
