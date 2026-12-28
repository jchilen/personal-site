import type { ReactNode } from 'react'
import { IconChevronCompactUp, IconTrash } from '@tabler/icons-react'
import { cn } from 'cn'
import { flatCardClass } from '@/components/card-styles'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { PanelHeader } from '@/components/panel-header'
import { eyebrowClass } from '@/components/text-styles'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { BrushPicker } from './brush-picker'
import { LOCK_REASONS } from './lock-reasons'
import type { MapDoc } from './map-state'
import { objectTitle, tileCount } from './map-text'
import type { Selected } from './selection'
import { ObjectSwatch, ZoneSwatch } from './swatches'
import type { Brush } from './tools'
import type { MapEditor } from './use-map-editor'
import { PanPad, ZoomControls } from './view-controls'
import type { Viewport } from './viewport-store'
import { zoneLook } from './zones'

function SidePanel({ children }: { children: ReactNode }) {
    return (
        <Card
            size="sm"
            className={cn(flatCardClass, 'min-h-0 overflow-y-auto')}
        >
            {children}
        </Card>
    )
}

export function LegendZonesPanel({
    doc,
    editor,
}: {
    doc: MapDoc | null
    editor: MapEditor
}) {
    const { brush, pickBrush } = editor
    return (
        <SidePanel>
            {doc && brush ? (
                <BrushPicker doc={doc} brush={brush} onPick={pickBrush} />
            ) : (
                <>
                    <PanelHeader number={1} label="Legend" />
                    <PanelHeader number={2} label="Zones" />
                </>
            )}
        </SidePanel>
    )
}

type SelectedPanelProps = {
    viewport: Viewport
    hasMap: boolean
    selected: Selected | null
    onDelete: () => void
}

export function SelectedPanel({
    viewport,
    hasMap,
    selected,
    onDelete,
}: SelectedPanelProps) {
    return (
        <SidePanel>
            <PanelHeader number={3} label="Selected" />
            {/* Only this part scrolls, so the pan pad and zoom are always in reach */}
            <div className="flex min-h-12 flex-1 flex-col gap-4 overflow-y-auto px-(--card-spacing) pb-1">
                {selected ? (
                    <SelectedThing selected={selected} onDelete={onDelete} />
                ) : (
                    <p className="text-muted-foreground">Nothing selected</p>
                )}
            </div>
            <div className="flex shrink-0 flex-col items-center gap-4 border-t pt-(--card-spacing)">
                <PanPad viewport={viewport} hasMap={hasMap} />
                <ZoomControls viewport={viewport} hasMap={hasMap} />
            </div>
        </SidePanel>
    )
}

// The heading says what kind of thing it is, and the line under it which one
function describeSelected({ thing, cells, isWhole }: Selected): {
    heading: string
    name?: string
    deleteLabel: string
} {
    if (!isWhole) {
        return {
            heading: `${tileCount(cells.size)} selected`,
            name:
                thing.layer === 'object'
                    ? objectTitle(thing.object)
                    : zoneLook(thing.zone).name,
            deleteLabel: cells.size === 1 ? 'Delete tile' : 'Delete tiles',
        }
    }
    return thing.layer === 'object'
        ? {
              heading: 'Placed object',
              name: objectTitle(thing.object),
              deleteLabel: 'Delete object',
          }
        : { heading: zoneLook(thing.zone).name, deleteLabel: 'Delete zone' }
}

function SelectedThing({
    selected,
    onDelete,
}: {
    selected: Selected
    onDelete: () => void
}) {
    const { heading, name, deleteLabel } = describeSelected(selected)
    const { thing } = selected
    return (
        <>
            <div className="flex items-center gap-3">
                {thing.layer === 'object' ? (
                    <ObjectSwatch {...thing.object} />
                ) : (
                    <ZoneSwatch zone={thing.zone} />
                )}
                <div className="min-w-0">
                    <h3 className="font-heading font-semibold wrap-break-word">
                        {heading}
                    </h3>
                    {name && (
                        <p className="text-sm wrap-break-word text-muted-foreground">
                            {name}
                        </p>
                    )}
                </div>
            </div>
            <Button type="button" variant="destructive" onClick={onDelete}>
                <IconTrash data-icon="inline-start" />
                {deleteLabel}
            </Button>
        </>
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
                        ? objectTitle(brush.type)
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
