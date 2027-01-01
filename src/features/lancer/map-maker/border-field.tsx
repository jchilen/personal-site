import {
    IconBan,
    IconEqual,
    IconLineDashed,
    IconMinus,
    type Icon,
} from '@tabler/icons-react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import { Hint } from '@/components/hint'
import { eyebrowClass } from '@/components/text-styles'
import { isOneOf } from '@/lib/one-of'
import type { Eyedropper } from './eyedropper'
import { nextRun } from './edit-runs'
import {
    BORDER_STYLES,
    BORDER_THICKNESSES,
    type Border,
    type BorderThickness,
} from './map-state'
import { borderColor } from './object-borders'
import { recolor } from './palette'
import { pictureClass } from './panel-styles'
import { ColorButton } from './type-fields'

// As small as the height's, so each row fits the panel
const buttonClass = cn(pictureClass, 'size-7')

const STYLE_CHOICES = ['none', ...BORDER_STYLES] as const

const STYLE_LOOKS: Record<
    (typeof STYLE_CHOICES)[number],
    { label: string; Icon: Icon }
> = {
    none: { label: 'No border', Icon: IconBan },
    solid: { label: 'Solid', Icon: IconMinus },
    dashed: { label: 'Dashed', Icon: IconLineDashed },
    double: { label: 'Double', Icon: IconEqual },
}

const THICKNESS_LABELS: Record<BorderThickness, string> = {
    S: 'Small',
    M: 'Medium',
    L: 'Large',
}

type BorderFieldProps = {
    border: Border | undefined
    /** The object's, which the border's starts out as a shade of */
    color: string
    eyedropper: Eyedropper
    /** Changes with the same `run` are one undo step */
    onChange: (border: Border | undefined, run: number) => void
}

/** The line just inside an object's outer edge, and once there is one, its color and thickness */
export function BorderField({
    border,
    color,
    eyedropper,
    onChange,
}: BorderFieldProps) {
    return (
        <div className="flex flex-col gap-1.5 short-desktop:gap-1">
            <div className="flex items-center justify-between gap-3">
                <span className={eyebrowClass}>Border</span>
                <ToggleGroup.Root
                    type="single"
                    aria-label="Border"
                    value={border?.style ?? 'none'}
                    onValueChange={(style) => {
                        if (style === 'none') onChange(undefined, nextRun())
                        else if (isOneOf(style, BORDER_STYLES)) {
                            const { thickness = 'M', ...rest } = border ?? {}
                            onChange({ ...rest, style, thickness }, nextRun())
                        }
                    }}
                    className="flex gap-1"
                >
                    {STYLE_CHOICES.map((style) => {
                        const { label, Icon } = STYLE_LOOKS[style]
                        return (
                            <Hint key={style} label={label}>
                                <ToggleGroup.Item
                                    value={style}
                                    aria-label={label}
                                    className={buttonClass}
                                >
                                    <Icon className="size-4.5" />
                                </ToggleGroup.Item>
                            </Hint>
                        )
                    })}
                </ToggleGroup.Root>
            </div>
            {border && (
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <ColorButton
                        label="Border color"
                        layer="object"
                        eyedropper={eyedropper}
                        colors={[borderColor(border, { color })]}
                        onChange={(change, run) => {
                            const before = borderColor(border, { color })
                            onChange(
                                { ...border, color: recolor(before, change) },
                                run,
                            )
                        }}
                    />
                    <ToggleGroup.Root
                        type="single"
                        aria-label="Border thickness"
                        value={border.thickness}
                        onValueChange={(thickness) => {
                            if (isOneOf(thickness, BORDER_THICKNESSES))
                                onChange({ ...border, thickness }, nextRun())
                        }}
                        className="flex gap-1"
                    >
                        {BORDER_THICKNESSES.map((thickness) => (
                            <Hint
                                key={thickness}
                                label={THICKNESS_LABELS[thickness]}
                            >
                                <ToggleGroup.Item
                                    value={thickness}
                                    aria-label={THICKNESS_LABELS[thickness]}
                                    className={cn(
                                        buttonClass,
                                        'font-heading text-xs font-semibold',
                                    )}
                                >
                                    {thickness}
                                </ToggleGroup.Item>
                            </Hint>
                        ))}
                    </ToggleGroup.Root>
                </div>
            )}
        </div>
    )
}
