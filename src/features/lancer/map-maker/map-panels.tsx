import type { ReactNode } from 'react'
import { IconChevronCompactUp } from '@tabler/icons-react'
import { cn } from 'cn'
import { flatCardClass } from '@/components/card-styles'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { PanelHeader } from '@/components/panel-header'
import { eyebrowClass } from '@/components/text-styles'
import { Card } from '@/components/ui/card'
import { LOCK_REASONS } from './lock-reasons'
import type { LegendType } from './map-state'
import { heightLabel } from './map-text'
import { numberColor } from './palette'
import { PanPad, ZoomControls } from './view-controls'
import type { Viewport } from './viewport-store'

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

export function LegendZonesPanel() {
    return (
        <SidePanel>
            <PanelHeader number={1} label="Legend" />
            <PanelHeader number={2} label="Zones" />
        </SidePanel>
    )
}

export function SelectedPanel({
    viewport,
    hasMap,
}: {
    viewport: Viewport
    hasMap: boolean
}) {
    return (
        <SidePanel>
            <PanelHeader number={3} label="Selected" />
            <p className="px-(--card-spacing) text-muted-foreground">
                Nothing selected
            </p>
            <div className="mt-auto flex flex-col items-center gap-4 border-t pt-(--card-spacing)">
                <PanPad viewport={viewport} hasMap={hasMap} />
                <ZoomControls viewport={viewport} hasMap={hasMap} />
            </div>
        </SidePanel>
    )
}

function HexSwatch({ color, label }: { color: string; label: string }) {
    return (
        <svg
            viewBox="0 0 26 30"
            aria-hidden="true"
            className="h-8 w-7 shrink-0"
        >
            <polygon
                points="13,0 26,7.5 26,22.5 13,30 0,22.5 0,7.5"
                fill={color}
            />
            <text
                x={13}
                y={15.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fill={numberColor(color)}
                className="font-heading font-bold"
            >
                {label}
            </text>
        </svg>
    )
}

/** What you're painting with, along the bottom of the phone layout. Phase 6 makes it open a drawer */
export function BrushBar({ brush }: { brush: LegendType }) {
    const height = heightLabel(brush.height)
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
                <HexSwatch color={brush.color} label={height} />
                <span className="flex-1 text-sm font-semibold text-foreground">
                    {brush.name ?? `Height ${height}`}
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
