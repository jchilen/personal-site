import { IconChevronCompactUp } from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { PanelHeader } from '@/components/panel-header'
import { eyebrowClass } from '@/components/text-styles'
import { BrushPicker } from './brush-picker'
import { LOCK_REASONS } from './lock-reasons'
import type { MapDoc } from './map-state'
import { titleOf } from './map-text'
import { SidePanel } from './side-panel'
import { ObjectSwatch, ZoneSwatch } from './swatches'
import type { Brush } from './tools'
import type { MapEditor } from './use-map-editor'
import { zoneLook } from './zones'

export function LegendZonesPanel({
    doc,
    editor,
    onAddZone,
    onResetLegend,
}: {
    doc: MapDoc | null
    editor: MapEditor
    onAddZone: () => void
    onResetLegend: () => void
}) {
    const { brush } = editor
    return (
        <SidePanel>
            {doc && brush ? (
                <BrushPicker
                    doc={doc}
                    brush={brush}
                    editor={editor}
                    onAddZone={onAddZone}
                    onResetLegend={onResetLegend}
                />
            ) : (
                <>
                    <PanelHeader number={1} label="Legend" />
                    <PanelHeader number={2} label="Zones" />
                </>
            )}
        </SidePanel>
    )
}

/** What you're painting with, along the bottom of the phone layout. Phase 6 makes it open a drawer */
export function BrushBar({ brush }: { brush: Brush }) {
    return (
        <Hint label={LOCK_REASONS.notReady}>
            <button
                type="button"
                aria-disabled="true"
                className={cn(
                    'flex items-center gap-3 border-t px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset',
                    lockedClass,
                )}
            >
                {brush.layer === 'object' ? (
                    <ObjectSwatch {...brush.type} />
                ) : (
                    <ZoneSwatch zone={brush.zone} />
                )}
                <span className="flex-1 text-sm font-semibold text-foreground">
                    {brush.layer === 'object'
                        ? titleOf(brush.type)
                        : zoneLook(brush.zone).name}
                </span>
                <span
                    className={cn(eyebrowClass, 'flex flex-col items-center')}
                >
                    <IconChevronCompactUp
                        aria-hidden="true"
                        className="size-5"
                    />
                    Legend
                </span>
            </button>
        </Hint>
    )
}
