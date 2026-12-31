import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { IconColorPicker } from '@tabler/icons-react'
import {
    ColorArea,
    ColorField as HexField,
    ColorPicker as ColorPickerState,
    ColorSlider,
    ColorSwatch,
    ColorSwatchPicker,
    ColorSwatchPickerItem,
    ColorThumb,
    Input,
    Label,
    parseColor,
    type Color,
    SliderTrack,
} from 'react-aria-components'
import { cn } from 'cn'
import { turnsOffClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { eyebrowClass } from '@/components/text-styles'
import type { Eyedropper } from './eyedropper'
import { notALogin } from './not-a-login'
import { OBJECT_PALETTE } from './palette'
import { pictureClass } from './panel-styles'
import { useEyedropper } from './use-eyedropper'

const thumbClass =
    'size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_black] data-focus-visible:size-5 data-focus-visible:ring-2 data-focus-visible:ring-ring'

type ColorPickerProps = {
    color: string
    recent: readonly string[]
    eyedropper: Eyedropper
    /** Also sent when the color it already shows is picked, since not every selected object may have it */
    onChange: (color: string) => void
}

/** The way colors are saved */
function toHex(color: Color): string {
    return color.toString('hex').toLowerCase()
}

/** Any color: a square for its strength and a strip for its hue, a hex code, or a ready-made one */
export function ColorPicker({
    color,
    recent,
    eyedropper,
    onChange,
}: ColorPickerProps) {
    // Kept as hue, saturation and brightness. A hex code can't hold the hue of black or a gray, so
    // reading it back from there would lose the hue partway through a drag
    const [value, setValue] = useState(() => parseColor(color).toFormat('hsb'))
    // The same as a hex code, up to date even between renders
    const shown = useRef(color)
    const isHexTyped = useRef(false)

    /**
     * Picks the color it already shows, which the library doesn't report by itself. This is also for the
     * end of a drag. The library sends a color with that, but the hue slider rounds it, so pressing its
     * handle without moving it would change the color by a shade
     */
    function pickShown(): void {
        onChange(shown.current)
    }

    /** For the Hex field, once it's done with */
    function pickShownHex(typed: string): void {
        if (`#${typed.replace('#', '').toLowerCase()}` === shown.current)
            pickShown()
    }

    const takeColor = useEffectEvent((taken: string): void => {
        setValue(parseColor(taken).toFormat('hsb'))
        shown.current = taken
        onChange(taken)
    })
    useEffect(
        () => eyedropper.connect((taken) => takeColor(taken)),
        [eyedropper],
    )

    return (
        <ColorPickerState
            value={value}
            onChange={(next) => {
                setValue(next.toFormat('hsb'))
                shown.current = toHex(next)
                onChange(shown.current)
            }}
        >
            <ColorArea
                colorSpace="hsb"
                xChannel="saturation"
                yChannel="brightness"
                onChangeEnd={pickShown}
                className="h-32 w-full"
            >
                <ColorThumb className={thumbClass} />
            </ColorArea>
            <ColorSlider colorSpace="hsb" channel="hue" onChangeEnd={pickShown}>
                <SliderTrack className="h-4 w-full">
                    <ColorThumb className={cn(thumbClass, 'top-1/2')} />
                </SliderTrack>
            </ColorSlider>
            <div className="flex items-end gap-2">
                <HexField className="flex min-w-0 flex-1 items-center gap-3">
                    <Label className={eyebrowClass}>Hex</Label>
                    <Input
                        {...notALogin}
                        onInput={() => {
                            isHexTyped.current = true
                        }}
                        onKeyDown={({ key, currentTarget }) => {
                            if (key === 'Enter')
                                pickShownHex(currentTarget.value)
                        }}
                        // Only passing through the field picks nothing
                        onBlur={({ currentTarget }) => {
                            if (isHexTyped.current)
                                pickShownHex(currentTarget.value)
                            isHexTyped.current = false
                        }}
                        className="h-8 w-full min-w-0 border-b border-input bg-transparent font-mono text-sm outline-none data-focused:border-ring"
                    />
                </HexField>
                <EyedropperButton eyedropper={eyedropper} />
            </div>
            <Swatches
                label="Palette"
                colors={OBJECT_PALETTE}
                onPick={onChange}
            />
            {recent.length > 0 && (
                <div className="flex flex-col gap-1.5">
                    <span className={eyebrowClass}>Recent</span>
                    <Swatches
                        label="Recent"
                        colors={recent}
                        onPick={onChange}
                    />
                </div>
            )}
        </ColorPickerState>
    )
}

function EyedropperButton({ eyedropper }: { eyedropper: Eyedropper }) {
    const isOn = useEyedropper(eyedropper)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const wasOn = useRef(false)

    // The map had the focus meanwhile
    useEffect(() => {
        if (wasOn.current && !isOn) {
            buttonRef.current?.focus({ preventScroll: true })
        }
        wasOn.current = isOn
    }, [isOn])

    return (
        <Hint label="Pick a color from the map">
            <button
                ref={buttonRef}
                type="button"
                aria-label="Pick a color from the map"
                aria-pressed={isOn}
                data-state={isOn ? 'on' : 'off'}
                onClick={() => {
                    if (isOn) eyedropper.stop()
                    else eyedropper.start()
                }}
                className={cn(pictureClass, turnsOffClass)}
            >
                <IconColorPicker className="size-4" />
            </button>
        </Hint>
    )
}

function Swatches({
    label,
    colors,
    onPick,
}: {
    label: string
    colors: readonly string[]
    onPick: (color: string) => void
}) {
    return (
        <ColorSwatchPicker
            aria-label={label}
            className="grid w-fit grid-cols-5 gap-2"
        >
            {colors.map((color) => (
                <ColorSwatchPickerItem
                    key={color}
                    color={color}
                    onPress={() => onPick(color)}
                    className="size-8 cursor-pointer border border-transparent p-0.75 outline-none data-focus-visible:ring-2 data-focus-visible:ring-ring data-hovered:border-muted-foreground data-selected:border-primary"
                >
                    <ColorSwatch className="size-full" />
                </ColorSwatchPickerItem>
            ))}
        </ColorSwatchPicker>
    )
}
