import { useState } from 'react'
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
    SliderTrack,
} from 'react-aria-components'
import { cn } from 'cn'
import { eyebrowClass } from '@/components/text-styles'
import { notALogin } from './not-a-login'
import { OBJECT_PALETTE } from './palette'

const thumbClass =
    'size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_black] data-focus-visible:size-5 data-focus-visible:ring-2 data-focus-visible:ring-ring'

type ColorPickerProps = {
    color: string
    recent: readonly string[]
    onChange: (color: string) => void
}

/** Any color: a square for its strength and a strip for its hue, a hex code, or a ready-made one */
export function ColorPicker({ color, recent, onChange }: ColorPickerProps) {
    // Kept as hue, saturation and brightness. A hex code can't hold the hue of black or a gray, so
    // reading it back from there would lose the hue partway through a drag
    const [value, setValue] = useState(() => parseColor(color).toFormat('hsb'))
    return (
        <ColorPickerState
            value={value}
            onChange={(next) => {
                setValue(next.toFormat('hsb'))
                onChange(next.toString('hex').toLowerCase())
            }}
        >
            <ColorArea
                colorSpace="hsb"
                xChannel="saturation"
                yChannel="brightness"
                className="h-32 w-full"
            >
                <ColorThumb className={thumbClass} />
            </ColorArea>
            <ColorSlider colorSpace="hsb" channel="hue">
                <SliderTrack className="h-4 w-full">
                    <ColorThumb className={cn(thumbClass, 'top-1/2')} />
                </SliderTrack>
            </ColorSlider>
            <HexField className="flex items-center gap-3">
                <Label className={eyebrowClass}>Hex</Label>
                <Input
                    {...notALogin}
                    className="h-8 w-full min-w-0 border-b border-input bg-transparent font-mono text-sm outline-none data-focused:border-ring"
                />
            </HexField>
            <Swatches label="Palette" colors={OBJECT_PALETTE} />
            {recent.length > 0 && (
                <div className="flex flex-col gap-1.5">
                    <span className={eyebrowClass}>Recent</span>
                    <Swatches label="Recent" colors={recent} />
                </div>
            )}
        </ColorPickerState>
    )
}

function Swatches({
    label,
    colors,
}: {
    label: string
    colors: readonly string[]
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
                    className="size-8 cursor-pointer border border-transparent p-0.75 outline-none data-focus-visible:ring-2 data-focus-visible:ring-ring data-hovered:border-muted-foreground data-selected:border-primary"
                >
                    <ColorSwatch className="size-full" />
                </ColorSwatchPickerItem>
            ))}
        </ColorSwatchPicker>
    )
}
