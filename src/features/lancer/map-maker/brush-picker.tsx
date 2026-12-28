import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import { choiceItemClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { PanelHeader } from '@/components/panel-header'
import type { MapDoc } from './map-state'
import { footprintLabel, objectTitle, zoneTitle } from './map-text'
import { ObjectSwatch } from './swatches'
import type { Brush, BrushChoice } from './tools'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    zoneLook,
    type ZoneKey,
} from './zones'

const itemClass = cn(
    choiceItemClass,
    'outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30',
)

type Option = { value: string; choice: BrushChoice }

function objectOption(id: string): Option {
    return { value: `object ${id}`, choice: { layer: 'object', id } }
}

function zoneOption(zone: ZoneKey): Option {
    return { value: `zone ${zone}`, choice: { layer: 'zone', zone } }
}

type BrushPickerProps = {
    doc: MapDoc
    brush: Brush
    onPick: (choice: BrushChoice) => void
}

/** The legend and the zones. Together they're one choice: what the tools paint with */
export function BrushPicker({ doc, brush, onPick }: BrushPickerProps) {
    const { grid, legend, customZoneTypes } = doc
    const zones = [
        ...BUILT_IN_ZONE_IDS,
        // Two custom types edited to match are the same zone, so they share a chip
        ...new Set(customZoneTypes.map(customZoneKey)),
    ]
    const options = [
        ...legend.map(({ id }) => objectOption(id)),
        ...zones.map(zoneOption),
    ]
    const current =
        brush.layer === 'object'
            ? objectOption(brush.type.id)
            : zoneOption(brush.zone)

    return (
        <ToggleGroup.Root
            type="single"
            orientation="vertical"
            aria-label="Brush"
            value={current.value}
            onValueChange={(value) => {
                // Clicking the current brush again sends '', which matches nothing
                const picked = options.find((option) => option.value === value)
                if (picked) onPick(picked.choice)
            }}
            className="flex flex-col gap-(--card-spacing)"
        >
            <PanelHeader number={1} label="Legend" />
            <div className="flex flex-col gap-1 px-3">
                {legend.map((type) => (
                    <ToggleGroup.Item
                        key={type.id}
                        value={objectOption(type.id).value}
                        className={cn(
                            itemClass,
                            'flex h-auto items-center gap-3 border-transparent px-3 py-2 text-left',
                        )}
                    >
                        <ObjectSwatch {...type} />
                        <span className="flex min-w-0 flex-col">
                            <span className="text-sm font-semibold wrap-break-word text-foreground">
                                {objectTitle(type)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {footprintLabel(grid.kind, type.footprint)}
                            </span>
                        </span>
                    </ToggleGroup.Item>
                ))}
            </div>
            <div className="border-t pt-(--card-spacing)">
                <PanelHeader number={2} label="Zones" />
            </div>
            <div className="flex flex-wrap gap-2 px-3">
                {zones.map((zone) => {
                    const { label, name } = zoneLook(zone)
                    return (
                        <Hint key={zone} label={label === name ? null : name}>
                            <ToggleGroup.Item
                                value={zoneOption(zone).value}
                                aria-label={zoneTitle(zone)}
                                className={cn(
                                    itemClass,
                                    'h-9 max-w-full truncate px-3 font-heading text-xs tracking-widest uppercase',
                                )}
                            >
                                {label}
                            </ToggleGroup.Item>
                        </Hint>
                    )
                })}
            </div>
        </ToggleGroup.Root>
    )
}
