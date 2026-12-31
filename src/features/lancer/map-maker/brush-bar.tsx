import type { Ref } from 'react'
import { IconChevronCompactUp } from '@tabler/icons-react'
import { useDrag } from '@use-gesture/react'
import { cn } from 'cn'
import { eyebrowClass } from '@/components/text-styles'
import { DRAWER_TABS, type DrawerTab } from './drawer'
import type { GridKind } from './map-state'
import { selectionTitle, titleOf } from './map-text'
import { ObjectSwatch, ThingSwatch, ZoneSwatch } from './swatches'
import type { Brush } from './tools'
import type { MapEditor } from './use-map-editor'
import { zoneLook } from './zones'

const DRAG_DISTANCE = 12

type BrushBarProps = {
    kind: GridKind
    brush: Brush
    editor: MapEditor
    isOpen: boolean
    onOpen: (tab: DrawerTab) => void
    barRef: Ref<HTMLButtonElement>
}

/** What's selected, or else what you're painting with. Tapping it or dragging it up opens the drawer */
export function BrushBar({
    kind,
    brush,
    editor: { selected, isAdding, pasting },
    isOpen,
    onOpen,
    barRef,
}: BrushBarProps) {
    const [first] = selected
    const brushTab = brush.layer === 'object' ? 'legend' : 'zones'
    const tab = selected.length > 0 || pasting ? 'selected' : brushTab
    const drag = useDrag(({ movement: [, y] }) => {
        if (y < -DRAG_DISTANCE && !isOpen) onOpen(tab)
    })

    function swatch() {
        if (selected.length > 1 || pasting) return null
        if (first) return <ThingSwatch kind={kind} thing={first.thing} />
        return brush.layer === 'object' ? (
            <ObjectSwatch kind={kind} {...brush.type} />
        ) : (
            <ZoneSwatch kind={kind} zone={brush.zone} />
        )
    }

    function title(): string {
        if (first) return selectionTitle(selected)
        if (pasting) return `Pasting ${pasting.title}`
        return brush.layer === 'object'
            ? titleOf(brush.type)
            : zoneLook(brush.zone).name
    }

    return (
        <button
            {...drag()}
            ref={barRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            onClick={() => onOpen(tab)}
            className="flex min-h-13 w-full touch-none items-center gap-3 border-t bg-card px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset"
        >
            {swatch()}
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">
                    {title()}
                </span>
                {/* It stays on with the drawer closed, where its toggle is out of sight */}
                {isAdding && (
                    <span className="text-xs text-primary">
                        Adding to selection
                    </span>
                )}
            </span>
            <span className={cn(eyebrowClass, 'flex flex-col items-center')}>
                <IconChevronCompactUp aria-hidden="true" className="size-5" />
                {DRAWER_TABS.find((option) => option.tab === tab)?.label}
            </span>
        </button>
    )
}
