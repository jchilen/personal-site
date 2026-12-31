import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { IconColorPicker } from '@tabler/icons-react'
import {
    ColorArea,
    ColorPicker as ColorPickerState,
    ColorSlider,
    ColorSwatch,
    ColorSwatchPicker,
    ColorSwatchPickerItem,
    ColorThumb,
    Label,
    parseColor,
    type Color,
    SliderOutput,
    SliderTrack,
} from 'react-aria-components'
import { cn } from 'cn'
import { turnsOffClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { eyebrowClass } from '@/components/text-styles'
import type { ColorUse, Eyedropper, TakenColor } from './eyedropper'
import { notALogin } from './not-a-login'
import {
    cleanColor,
    isHexColor,
    OBJECT_PALETTE,
    opacityOf,
    recolor,
    solidColor,
    withOpacity,
    type ColorChange,
} from './palette'
import { pictureClass } from './panel-styles'
import { checkered } from './checkered'
import { useEyedropper } from './use-eyedropper'

const thumbClass =
    'size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_black] data-focus-visible:size-5 data-focus-visible:ring-2 data-focus-visible:ring-ring'

type ColorPickerProps = {
    color: string
    recent: readonly string[]
    /** What the color is for */
    layer: ColorUse
    eyedropper: Eyedropper
    /**
     * Only what was picked, since the selected objects can differ in the rest. Also sent when it's what
     * the picker already shows, for the same reason
     */
    onChange: (change: ColorChange) => void
}

const bothOf = (color: string): Required<ColorChange> => ({
    color: solidColor(color),
    opacity: opacityOf(color),
})

const pickerValue = (color: string): Color => parseColor(color).toFormat('hsba')

/**
 * Any color: a square for its strength and strips for its hue and opacity, a hex code, one from the map,
 * or a ready-made one
 */
export function ColorPicker({
    color,
    recent,
    layer,
    eyedropper,
    onChange,
}: ColorPickerProps) {
    // Kept as hue, saturation and brightness. A hex code can't hold the hue of black or a gray, so
    // reading it back from there would lose the hue partway through a drag
    const [value, setValue] = useState(() => pickerValue(color))
    const shown = cleanColor(value.toString('hexa'))
    // The same, up to date even between renders
    const latest = useRef(color)

    /**
     * Picks what it already shows, which the library doesn't report by itself. This is also for the end
     * of a drag. The library sends a color with that, but the hue slider rounds it, so pressing its
     * handle without moving it would change the color by a shade
     */
    function pickShown(part: keyof ColorChange): void {
        onChange({ [part]: bothOf(latest.current)[part] })
    }

    function pick(change: ColorChange): void {
        const next = recolor(latest.current, change)
        if (next !== latest.current) setValue(pickerValue(next))
        latest.current = next
        onChange(change)
    }

    const takeColor = useEffectEvent((taken: TakenColor) => {
        const { color, opacity } = bothOf(taken.color)
        // Zones are usually faint and objects solid, so an opacity only suits its own kind. The map
        // itself never takes one
        pick(taken.layer === layer ? { color, opacity } : { color })
    })
    useEffect(
        () => eyedropper.connect((taken) => takeColor(taken)),
        [eyedropper],
    )

    return (
        <ColorPickerState
            value={value}
            onChange={(next) => {
                setValue(next.toFormat('hsba'))
                const before = bothOf(latest.current)
                latest.current = cleanColor(next.toString('hexa'))
                const after = bothOf(latest.current)
                const change = {
                    ...(after.color !== before.color && { color: after.color }),
                    ...(after.opacity !== before.opacity && {
                        opacity: after.opacity,
                    }),
                }
                // Moving the hue of a gray changes nothing yet
                if (Object.keys(change).length > 0) onChange(change)
            }}
        >
            <ColorArea
                colorSpace="hsb"
                xChannel="saturation"
                yChannel="brightness"
                onChangeEnd={() => pickShown('color')}
                className="h-32 w-full"
            >
                <ColorThumb className={thumbClass} />
            </ColorArea>
            <ColorSlider
                colorSpace="hsb"
                channel="hue"
                onChangeEnd={() => pickShown('color')}
            >
                <SliderTrack className="h-4 w-full">
                    <ColorThumb className={cn(thumbClass, 'top-1/2')} />
                </SliderTrack>
            </ColorSlider>
            <ColorSlider
                colorSpace="hsb"
                channel="alpha"
                onChangeEnd={() => pickShown('opacity')}
                className="flex flex-col gap-2"
            >
                <div className="flex justify-between">
                    <Label className={eyebrowClass}>Opacity</Label>
                    <SliderOutput className="text-sm leading-none tabular-nums" />
                </div>
                <SliderTrack
                    data-testid="opacity-track"
                    className="h-4 w-full"
                    style={checkered(withOpacity(shown, 0), {
                        to: solidColor(shown),
                    })}
                >
                    <ColorThumb className={cn(thumbClass, 'top-1/2')} />
                </SliderTrack>
            </ColorSlider>
            <div className="flex items-end gap-2">
                <HexField
                    color={shown}
                    onPick={pick}
                    onPickShown={() => pickShown('color')}
                />
                <EyedropperButton eyedropper={eyedropper} />
            </div>
            <Swatches
                label="Palette"
                // At the opacity it already has, so only the color changes
                colors={OBJECT_PALETTE.map((solid) => ({
                    color: withOpacity(solid, opacityOf(shown)),
                    looks: solid,
                }))}
                onPick={(picked) => pick({ color: solidColor(picked) })}
            />
            {recent.length > 0 && (
                <div className="flex flex-col gap-1.5">
                    <span className={eyebrowClass}>Recent</span>
                    <Swatches
                        label="Recent"
                        colors={recent.map((color) => ({
                            color,
                            looks: color,
                        }))}
                        onPick={(picked) => pick(bothOf(picked))}
                    />
                </div>
            )}
        </ColorPickerState>
    )
}

/** What was typed, or null if it isn't a hex code. Its opacity stays as it is unless that's typed too */
function parseHex(text: string): ColorChange | null {
    const digits = text.trim().replace(/^#/, '').toLowerCase()
    // The short way, with each digit standing for two
    const full =
        digits.length === 3 || digits.length === 4
            ? digits.replaceAll(/./g, '$&$&')
            : digits
    const color = `#${full}`
    if (!isHexColor(color)) return null
    return full.length === 6 ? { color } : bothOf(color)
}

type HexFieldProps = {
    color: string
    onPick: (change: ColorChange) => void
    onPickShown: () => void
}

/** The library's own hex field only takes 6 digits, so it has no way to type an opacity */
function HexField({ color, onPick, onPickShown }: HexFieldProps) {
    const id = useId()
    const [typed, setTyped] = useState<string | null>(null)

    function save(): void {
        const change = typed === null ? null : parseHex(typed)
        if (change) onPick(change)
        setTyped(null)
    }

    return (
        <div className="flex min-w-0 flex-1 items-center gap-3">
            <label htmlFor={id} className={eyebrowClass}>
                Hex
            </label>
            <input
                {...notALogin}
                id={id}
                type="text"
                spellCheck={false}
                value={typed ?? color.toUpperCase()}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={({ key }) => {
                    if (key !== 'Enter') return
                    if (typed === null) onPickShown()
                    else save()
                }}
                // Only passing through the field picks nothing
                onBlur={save}
                className="h-8 w-full min-w-0 border-b border-input bg-transparent font-mono text-sm outline-none focus:border-ring"
            />
        </div>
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
    /** `looks` is what's shown for each */
    colors: readonly { color: string; looks: string }[]
    onPick: (color: string) => void
}) {
    return (
        <ColorSwatchPicker
            aria-label={label}
            className="grid w-fit grid-cols-5 gap-2"
        >
            {colors.map(({ color, looks }) => (
                <ColorSwatchPickerItem
                    // An item can't change its color
                    key={color}
                    color={color}
                    onPress={() => onPick(color)}
                    className="size-8 cursor-pointer border border-transparent p-0.75 outline-none data-focus-visible:ring-2 data-focus-visible:ring-ring data-hovered:border-muted-foreground data-selected:border-primary"
                >
                    <ColorSwatch
                        color={looks}
                        className="size-full"
                        style={checkered(looks)}
                    />
                </ColorSwatchPickerItem>
            ))}
        </ColorSwatchPicker>
    )
}
