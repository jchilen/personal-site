import { lazy, Suspense, useState } from 'react'
import { IconFlipVertical, IconPalette } from '@tabler/icons-react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import { lockedClass, turnsOffClass } from '@/components/field-styles'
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
import { sharedValue } from './legend'
import { LOCK_REASONS } from './lock-reasons'
import type { GridKind } from './map-state'
import { footprintLabel } from './map-text'
import { loadRecentColors, storeRecentColor } from './page-settings-storage'
import { pictureClass } from './panel-styles'
import { DESKTOP_QUERY } from './screen-sizes'
import { FootprintIcon } from './swatches'

// Most of the page's code, so it's downloaded only once a color button is about to be used
const loadColorPicker = () => import('./color-picker')
const ColorPicker = lazy(async () => ({
    default: (await loadColorPicker()).ColorPicker,
}))

/** Starts the download early. If it fails, opening the picker says so */
function preloadColorPicker(): void {
    loadColorPicker().catch(() => {})
}

// The Selected panel's controls. Labels sit beside their fields, to save height.

type FootprintFieldProps = {
    kind: GridKind
    size: FootprintSize
    onChange: (size: FootprintSize) => void
    /** Left out where there's nothing to flip: zones and square maps */
    flip?: { flipped: boolean; onChange: (flipped: boolean) => void }
}

export function FootprintField({
    kind,
    size: current,
    onChange,
    flip,
}: FootprintFieldProps) {
    const canFlip = current === 2
    return (
        <div className="flex flex-col gap-1.5 short-desktop:gap-0.5">
            <span className={cn(eyebrowClass, 'leading-none')}>Footprint</span>
            <div className="flex gap-1">
                <ToggleGroup.Root
                    type="single"
                    aria-label="Footprint"
                    value={String(current)}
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
                                    className={pictureClass}
                                >
                                    <FootprintIcon kind={kind} size={size} />
                                </ToggleGroup.Item>
                            </Hint>
                        )
                    })}
                </ToggleGroup.Root>
                {flip && (
                    <Hint
                        label="Flip"
                        reason={
                            canFlip ? undefined : LOCK_REASONS.onlyTriangleFlips
                        }
                    >
                        <button
                            type="button"
                            aria-label="Flip"
                            aria-pressed={canFlip && flip.flipped}
                            aria-disabled={!canFlip}
                            data-state={canFlip && flip.flipped ? 'on' : 'off'}
                            onClick={() => {
                                if (canFlip) flip.onChange(!flip.flipped)
                            }}
                            className={cn(
                                pictureClass,
                                canFlip ? turnsOffClass : lockedClass,
                            )}
                        >
                            <IconFlipVertical className="size-4" />
                        </button>
                    </Hint>
                )}
            </div>
        </div>
    )
}

type ColorFieldProps = {
    /** One for each thing that's selected */
    colors: readonly string[]
    /** `run` goes up each time the picker opens, so everything tried in it is one undo step */
    onChange: (color: string, run: number) => void
}

export function ColorField({ colors, onChange }: ColorFieldProps) {
    const color = sharedValue(colors)
    // The phone layout has no room beside the button
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const [run, setRun] = useState(0)
    const [colorAtOpen, setColorAtOpen] = useState<string | null>(null)
    const [recent, setRecent] = useState<readonly string[]>([])

    function changeOpen(open: boolean): void {
        if (open) {
            setRun(run + 1)
            setColorAtOpen(color)
            setRecent(loadRecentColors())
        } else if (color !== null && color !== colorAtOpen) {
            storeRecentColor(color)
        }
    }

    return (
        <div className="flex items-center justify-between gap-3">
            <span className={eyebrowClass}>Color</span>
            <Popover onOpenChange={changeOpen}>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        onPointerEnter={preloadColorPicker}
                        onFocus={preloadColorPicker}
                        aria-label={`${color ?? 'Mixed'}, color`}
                        className="h-8 gap-2 px-2 font-mono font-normal tracking-normal normal-case short-desktop:h-7"
                    >
                        {color === null ? (
                            <span className="font-sans">Mixed</span>
                        ) : (
                            <>
                                <span
                                    className="size-4"
                                    style={{ backgroundColor: color }}
                                />
                                {color}
                            </>
                        )}
                        <IconPalette className="text-muted-foreground" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    side={isDesktop ? 'left' : 'top'}
                    align="start"
                    aria-label="Color"
                    collisionPadding={8}
                    className={cn('w-60', reducedMotionClass)}
                >
                    <ErrorBoundary fallback={<PickerError />}>
                        {/* As tall as the picker without recent colors, so it opens in the right place */}
                        <Suspense fallback={<div className="h-74" />}>
                            <ColorPicker
                                color={color ?? colors[0]}
                                recent={recent}
                                onChange={(next) => onChange(next, run)}
                            />
                        </Suspense>
                    </ErrorBoundary>
                </PopoverContent>
            </Popover>
        </div>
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
