import { lazy, Suspense, useRef, useState } from 'react'
import { IconPalette } from '@tabler/icons-react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import { ErrorBoundary } from '@/components/error-boundary'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { ReloadButton } from '@/components/reload-button'
import { eyebrowClass } from '@/components/text-styles'
import { Button } from '@/components/ui/button'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import { useMediaQuery } from '@/hooks/use-media-query'
import { FOOTPRINT_SIZES, type FootprintSize } from '@/lib/grid/types'
import { checkered } from './checkered'
import { nextRun } from './edit-runs'
import type { ColorUse, Eyedropper } from './eyedropper'
import { sharedValue } from './legend'
import type { CustomShape, GridKind } from './map-state'
import { footprintLabel } from './map-text'
import { loadRecentColors, storeRecentColor } from './page-settings-storage'
import type { ColorChange } from './palette'
import { pictureClass } from './panel-styles'
import { DESKTOP_QUERY } from './screen-sizes'
import { FootprintIcon, NewShapeIcon } from './swatches'
import { useEyedropper } from './use-eyedropper'

// Most of the page's code, so it's downloaded only once a color button is about to be used
const loadColorPicker = () => import('./color-picker')
const ColorPicker = lazy(async () => ({
    default: (await loadColorPicker()).ColorPicker,
}))

/** Starts the download early. If it fails, opening the picker says so */
function preloadColorPicker(): void {
    loadColorPicker().catch(() => {})
}

// The Selected panel's controls, some shared with the Map window. Labels sit beside their fields, to save height.

const CUSTOM = 'custom'

type FootprintFieldProps = {
    kind: GridKind
    /** Null while a custom one is picked */
    size: FootprintSize | null
    onChange: (size: FootprintSize) => void
    /** Left out for zones, which only have the usual sizes */
    custom?: {
        /** Null until there is one */
        shape: CustomShape | null
        onEdit: () => void
    }
}

export function FootprintField({
    kind,
    size: current,
    onChange,
    custom,
}: FootprintFieldProps) {
    // Six of them only fit in the desktop panel if they're a little smaller
    const itemClass = cn(pictureClass, custom && 'min-[1200px]:size-7')
    const customLabel = custom?.shape
        ? 'Edit custom shape'
        : 'Draw your own shape'
    return (
        <div className="flex flex-col gap-1.5 short-desktop:gap-0.5">
            <span className={cn(eyebrowClass, 'leading-none')}>Footprint</span>
            <ToggleGroup.Root
                type="single"
                aria-label="Footprint"
                value={current === null ? CUSTOM : String(current)}
                onValueChange={(value) => {
                    const size = FOOTPRINT_SIZES.find(
                        (size) => String(size) === value,
                    )
                    if (size) onChange(size)
                }}
                className="flex gap-1"
            >
                {FOOTPRINT_SIZES.map((size) => {
                    const label = footprintLabel(kind, size)
                    return (
                        <Hint key={size} label={label}>
                            <ToggleGroup.Item
                                value={String(size)}
                                aria-label={label}
                                className={itemClass}
                            >
                                <FootprintIcon kind={kind} footprint={size} />
                            </ToggleGroup.Item>
                        </Hint>
                    )
                })}
                {custom && (
                    <Hint label={customLabel}>
                        <ToggleGroup.Item
                            value={CUSTOM}
                            aria-label={customLabel}
                            onClick={custom.onEdit}
                            className={itemClass}
                        >
                            {custom.shape ? (
                                <FootprintIcon
                                    kind={kind}
                                    footprint={custom.shape}
                                />
                            ) : (
                                <NewShapeIcon kind={kind} />
                            )}
                        </ToggleGroup.Item>
                    </Hint>
                )}
            </ToggleGroup.Root>
        </div>
    )
}

type ColorButtonProps = {
    label: string
    /** One for each thing that's selected */
    colors: readonly string[]
    /** What the color is for */
    layer: ColorUse
    eyedropper: Eyedropper
    /** Where the picker opens on desktop */
    side?: 'left' | 'right'
    /** `run` goes up each time the picker opens, so everything tried in it is one undo step */
    onChange: (change: ColorChange, run: number) => void
}

export function ColorField({
    label = 'Color',
    ...button
}: Omit<ColorButtonProps, 'label'> & { label?: string }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className={eyebrowClass}>{label}</span>
            <ColorButton label={label} {...button} />
        </div>
    )
}

/** Opens the color picker. Shows its color, without the label */
export function ColorButton({
    label,
    colors,
    layer,
    eyedropper,
    side = 'left',
    onChange,
}: ColorButtonProps) {
    const color = sharedValue(colors)
    // The phone layout has no room beside the button
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const isPickingColor = useEyedropper(eyedropper)
    const [run, setRun] = useState(0)
    // Each change replaces the last one from the same run, so it has everything picked in it so far
    const picked = useRef<ColorChange>({})
    const [colorAtOpen, setColorAtOpen] = useState<string | null>(null)
    const [recent, setRecent] = useState<readonly string[]>([])

    function changeOpen(open: boolean): void {
        if (open) {
            setRun(nextRun())
            picked.current = {}
            setColorAtOpen(color)
            setRecent(loadRecentColors())
        } else if (color !== null && color !== colorAtOpen) {
            storeRecentColor(color)
        }
    }

    return (
        <Popover onOpenChange={changeOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    onPointerEnter={preloadColorPicker}
                    onFocus={preloadColorPicker}
                    aria-label={`${color ?? 'Mixed'}, ${label.toLowerCase()}`}
                    className="h-8 gap-2 px-2 font-mono font-normal tracking-normal normal-case short-desktop:h-7"
                >
                    {color === null ? (
                        <span className="font-sans">Mixed</span>
                    ) : (
                        <>
                            <span className="size-4" style={checkered(color)} />
                            {color}
                        </>
                    )}
                    <IconPalette className="text-muted-foreground" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                side={isDesktop ? side : 'top'}
                align="start"
                aria-label={label}
                collisionPadding={8}
                onInteractOutside={(event) => {
                    if (eyedropper.keepsOpen(event.target))
                        event.preventDefault()
                }}
                onEscapeKeyDown={(event) => {
                    if (!isPickingColor) return
                    event.preventDefault()
                    eyedropper.stop()
                }}
                className={cn(
                    // Sideways phones aren't as tall as the picker
                    'max-h-(--radix-popover-content-available-height) w-60 overflow-y-auto *:shrink-0',
                    reducedMotionClass,
                    // Away with the drawer. Only invisible, it would still block taps on the map
                    isPickingColor && !isDesktop && 'hidden',
                )}
            >
                <ErrorBoundary fallback={<PickerError />}>
                    {/* As tall as the picker without recent colors, so it opens in the right place */}
                    <Suspense fallback={<div className="h-74" />}>
                        <ColorPicker
                            color={color ?? colors[0]}
                            recent={recent}
                            layer={layer}
                            eyedropper={eyedropper}
                            onChange={(change) => {
                                picked.current = {
                                    ...picked.current,
                                    ...change,
                                }
                                onChange(picked.current, run)
                            }}
                        />
                    </Suspense>
                </ErrorBoundary>
            </PopoverContent>
        </Popover>
    )
}

function PickerError() {
    return (
        <div role="alert" className="flex flex-col items-start gap-3 text-sm">
            The color picker didn't load.
            <ReloadButton />
        </div>
    )
}
