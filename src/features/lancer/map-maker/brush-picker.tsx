import {
    useRef,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
} from 'react'
import {
    IconBookmark,
    IconDownload,
    IconPlus,
    IconRestore,
    IconUpload,
} from '@tabler/icons-react'
import { ToggleGroup } from 'radix-ui'
import { cn } from 'cn'
import {
    choiceItemClass,
    lockedButtonClass,
    lockedClass,
    plainChoiceItemClass,
} from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { PanelHeader } from '@/components/panel-header'
import { Button } from '@/components/ui/button'
import { useFlip } from '@/hooks/use-flip'
import { useFocusAfterRender } from '@/hooks/use-focus-after-render'
import { neighborAfterRemoval } from '@/lib/focus'
import { isDeleteKey } from './input-mapping'
import { LoadedTypesNotice } from './loaded-types-notice'
import { LOCK_REASONS } from './lock-reasons'
import {
    canPlaceZone,
    isDefaultLegend,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    MAX_PLACED_ZONES,
    type CustomZoneType,
    type LegendType,
    type MapDoc,
    type Height,
} from './map-state'
import {
    footprintLabel,
    titleOf,
    zoneTitle,
    type TypesKind,
    heightLabel,
} from './map-text'
import { solidColor } from './palette'
import { CustomShapeIcon, TypeSwatch } from './swatches'
import { IconButton } from './toolbar-parts'
import { typeFootprint, type Brush, type BrushChoice } from './tools'
import { TrashButton } from './trash-button'
import type { TypeFromObject } from './type-from-object'
import type { MapEditor } from './use-map-editor'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    zoneLook,
    type ZoneKey,
} from './zones'

const focusClass =
    'outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30'
const headerButtonsClass = 'absolute -top-1 right-3 flex gap-0.5'
const appearClass = cn('animate-in duration-200 fade-in-0', reducedMotionClass)

type Option = { value: string; choice: BrushChoice }

function objectOption(id: string): Option {
    return { value: `object ${id}`, choice: { layer: 'object', id } }
}

function zoneOption(zone: ZoneKey): Option {
    return { value: `zone ${zone}`, choice: { layer: 'zone', zone } }
}

/** What the last load of object types or custom zones did */
export type TypesNotice = {
    /** New for each load, so the same words are read out again */
    id: number
    kind: TypesKind
    text: string
}

/** Keeping object types or custom zones without the rest of the map, in this browser or in files */
export type TypesFiles = {
    onOpenSavedTypes: (kind: TypesKind) => void
    onDownloadTypes: (kind: TypesKind) => void
    onUploadTypes: (kind: TypesKind) => void
    typesNotice: TypesNotice | null
    onDismissTypesNotice: () => void
}

const TYPES_LABELS = {
    objectTypes: {
        saved: 'Saved object types',
        download: 'Download object types',
        upload: 'Upload object types',
    },
    customZones: {
        saved: 'Saved custom zones',
        download: 'Download custom zones',
        upload: 'Upload custom zones',
    },
} as const

type BrushPickerProps = TypesFiles & {
    legendRef?: RefObject<HTMLDivElement | null>
    /** The phone layout has a tab for each part, titled by the tab. Desktop shows both */
    part?: 'legend' | 'zones'
    doc: MapDoc
    brush: Brush
    editor: MapEditor
    onAddZone: () => void
    onResetLegend: () => void
}

/** The legend and the zones. Together they're one choice: what the tools paint with */
export function BrushPicker({
    legendRef,
    part,
    doc,
    brush,
    editor,
    onAddZone,
    onResetLegend,
    onOpenSavedTypes,
    onDownloadTypes,
    onUploadTypes,
    typesNotice,
    onDismissTypesNotice,
}: BrushPickerProps) {
    const { grid, legend, customZoneTypes } = doc
    // Two custom types edited to match are the same zone, so they share a chip
    const customZones = new Map<ZoneKey, CustomZoneType>(
        customZoneTypes.map((type) => [customZoneKey(type), type]),
    )
    const zones: ZoneKey[] = [...BUILT_IN_ZONE_IDS, ...customZones.keys()]
    const legendIsFull = legend.length >= MAX_LEGEND_TYPES
    // A new zone couldn't be placed on a map that already has the most
    const addZoneLockedReason =
        doc.zones.size >= MAX_PLACED_ZONES
            ? LOCK_REASONS.mapZonesFull
            : customZoneTypes.length >= MAX_CUSTOM_ZONE_TYPES
              ? LOCK_REASONS.zonesFull
              : null
    const options = [
        ...legend.map(({ id }) => objectOption(id)),
        ...zones.map(zoneOption),
    ]
    const current =
        brush.layer === 'object'
            ? objectOption(brush.type.id)
            : zoneOption(brush.zone)
    // While pasting, neither is what a click places
    const lit = editor.pasting ? '' : current.value

    const rows = useRef(new Map<string, HTMLElement>())
    const addTypeRef = useRef<HTMLButtonElement>(null)
    const uploadTypesRef = useRef<HTMLButtonElement>(null)
    const uploadZonesRef = useRef<HTMLButtonElement>(null)
    const flip = useFlip<string>()
    const focusAfterRender = useFocusAfterRender()

    function rowRef(value: string) {
        return (node: HTMLElement | null): void => {
            if (node) rows.current.set(value, node)
            else rows.current.delete(value)
        }
    }

    function deleteType(type: LegendType): void {
        const next = neighborAfterRemoval(legend, legend.indexOf(type))
        focusAfterRender(() =>
            next
                ? rows.current.get(objectOption(next.id).value)
                : addTypeRef.current,
        )
        flip.measure()
        editor.removeLegendType(type)
    }

    function deleteZone(zone: ZoneKey, type: CustomZoneType): void {
        const next = neighborAfterRemoval(zones, zones.indexOf(zone))
        focusAfterRender(() => next && rows.current.get(zoneOption(next).value))
        flip.measure()
        editor.removeCustomZone(type)
    }

    /** Fingers can't hover, so the phone layout has it on the lit row */
    function showsTrash(value: string): boolean {
        return part !== undefined && value === lit
    }

    function resetButton(variant: 'ghost' | 'outline', className?: string) {
        return (
            <IconButton
                label="Reset object types"
                icon={IconRestore}
                variant={variant}
                className={className}
                lockedReason={
                    isDefaultLegend(doc)
                        ? LOCK_REASONS.defaultLegend
                        : undefined
                }
                onClick={onResetLegend}
            />
        )
    }

    const uploadRefs = {
        objectTypes: uploadTypesRef,
        customZones: uploadZonesRef,
    }

    function typesButtons(
        kind: TypesKind,
        variant: 'ghost' | 'outline',
        className?: string,
    ) {
        const labels = TYPES_LABELS[kind]
        const types = kind === 'objectTypes' ? legend : customZoneTypes
        return (
            <>
                <IconButton
                    label={labels.saved}
                    icon={IconBookmark}
                    variant={variant}
                    className={className}
                    onClick={() => onOpenSavedTypes(kind)}
                />
                <IconButton
                    label={labels.download}
                    icon={IconDownload}
                    variant={variant}
                    className={className}
                    lockedReason={
                        types.length === 0
                            ? LOCK_REASONS.nothingToDownload[kind]
                            : undefined
                    }
                    onClick={() => onDownloadTypes(kind)}
                />
                <IconButton
                    ref={uploadRefs[kind]}
                    label={labels.upload}
                    icon={IconUpload}
                    variant={variant}
                    className={className}
                    onClick={() => onUploadTypes(kind)}
                />
            </>
        )
    }

    function notice(kind: TypesKind, className?: string) {
        if (typesNotice?.kind !== kind) return null
        return (
            <LoadedTypesNotice
                key={typesNotice.id}
                text={typesNotice.text}
                className={className}
                onDismiss={() => {
                    onDismissTypesNotice()
                    focusAfterRender(() => uploadRefs[kind].current)
                }}
            />
        )
    }

    // One choice, but a group for each list. Tabbing into a group goes straight to its lit item, so any
    // other button inside it and before that item would be skipped
    const groupProps = {
        type: 'single',
        orientation: 'vertical',
        value: lit,
        onValueChange: (value: string): void => {
            // Clicking the current brush again sends '', which still brings it up in the panel
            const { choice } =
                options.find((option) => option.value === value) ?? current
            const isLocked =
                choice.layer === 'zone' && !canPlaceZone(doc, choice.zone)
            if (!isLocked) editor.pickBrush(choice)
        },
    } as const

    return (
        <div
            role="group"
            aria-label="Brush"
            className="flex flex-col gap-(--card-spacing)"
        >
            {part !== 'zones' && (
                <div
                    ref={legendRef}
                    className="flex flex-col gap-(--card-spacing)"
                >
                    {!part && (
                        <div className="relative">
                            <PanelHeader label="Objects" />
                            <div className={headerButtonsClass}>
                                {resetButton('ghost', 'size-7')}
                                {typesButtons('objectTypes', 'ghost', 'size-7')}
                            </div>
                        </div>
                    )}
                    {!part && notice('objectTypes', 'mx-3')}
                    <div className="flex flex-col gap-1 px-3">
                        <ToggleGroup.Root
                            {...groupProps}
                            aria-label="Objects"
                            className="flex flex-col gap-1"
                        >
                            {legend.map((type) => {
                                const { value } = objectOption(type.id)
                                const title = titleOf(type)
                                return (
                                    <DeletableRow
                                        key={type.id}
                                        title={title}
                                        rowRef={flip.ref(value)}
                                        onDelete={() => deleteType(type)}
                                        showsTrash={showsTrash(value)}
                                        className={appearClass}
                                        buttonClassName="right-13"
                                    >
                                        <ToggleGroup.Item
                                            ref={rowRef(value)}
                                            value={value}
                                            aria-keyshortcuts="Delete"
                                            className={cn(
                                                choiceItemClass,
                                                focusClass,
                                                'flex h-auto w-full items-center gap-3 border-transparent px-3 py-2 text-left',
                                            )}
                                        >
                                            <TypeSwatch
                                                kind={grid.kind}
                                                type={type}
                                            />
                                            <span className="flex min-w-0 flex-col">
                                                <span className="text-sm font-semibold wrap-break-word text-foreground">
                                                    {title}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {footprintLabel(
                                                        grid.kind,
                                                        typeFootprint(
                                                            grid.kind,
                                                            type,
                                                        ),
                                                    )}
                                                </span>
                                            </span>
                                            <HeightBox height={type.height} />
                                        </ToggleGroup.Item>
                                    </DeletableRow>
                                )
                            })}
                        </ToggleGroup.Root>
                        {editor.isOverLegend && editor.newType && (
                            <DropArea newType={editor.newType} />
                        )}
                        <div
                            ref={flip.ref('add type')}
                            className="mt-1 flex gap-1.5"
                        >
                            <Hint
                                label={
                                    legendIsFull
                                        ? LOCK_REASONS.legendFull
                                        : null
                                }
                            >
                                <Button
                                    ref={addTypeRef}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    aria-disabled={legendIsFull}
                                    className={cn(
                                        'flex-1',
                                        legendIsFull && lockedButtonClass,
                                    )}
                                    onClick={() => {
                                        if (legendIsFull) return
                                        flip.measure()
                                        editor.addLegendType()
                                    }}
                                >
                                    <IconPlus data-icon="inline-start" />
                                    Add type
                                </Button>
                            </Hint>
                            {part && (
                                <>
                                    {resetButton('outline')}
                                    {typesButtons('objectTypes', 'outline')}
                                </>
                            )}
                        </div>
                        {part && notice('objectTypes', 'mt-1')}
                    </div>
                </div>
            )}
            {!part && (
                <div
                    ref={flip.ref('zones title')}
                    className="border-t pt-(--card-spacing)"
                >
                    <div className="relative">
                        <PanelHeader label="Zones" />
                        <div className={headerButtonsClass}>
                            {typesButtons('customZones', 'ghost', 'size-7')}
                        </div>
                    </div>
                </div>
            )}
            {!part && notice('customZones', 'mx-3')}
            {part !== 'legend' && (
                <div
                    ref={flip.ref('zones')}
                    className="flex flex-col gap-3 px-3 pb-1"
                >
                    <ToggleGroup.Root
                        {...groupProps}
                        aria-label="Zones"
                        className="flex flex-wrap gap-2"
                    >
                        {zones.map((zone) => {
                            const { value } = zoneOption(zone)
                            const { label, name, color } = zoneLook(zone)
                            const custom = customZones.get(zone)
                            const isLocked = !canPlaceZone(doc, zone)
                            const hint = label === name ? null : name
                            const chip = (
                                <Hint
                                    label={
                                        isLocked
                                            ? LOCK_REASONS.mapZonesFull
                                            : hint
                                    }
                                >
                                    <ToggleGroup.Item
                                        ref={rowRef(value)}
                                        value={value}
                                        aria-label={zoneTitle(zone)}
                                        aria-disabled={isLocked}
                                        aria-keyshortcuts={
                                            custom ? 'Delete' : undefined
                                        }
                                        className={cn(
                                            plainChoiceItemClass,
                                            focusClass,
                                            'relative h-9 max-w-full truncate pr-3 pl-4 font-heading text-xs tracking-widest uppercase',
                                            custom && 'pr-8',
                                            isLocked && lockedClass,
                                        )}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="absolute inset-y-0 left-0 w-1"
                                            style={{
                                                backgroundColor:
                                                    solidColor(color),
                                            }}
                                        />
                                        {label}
                                    </ToggleGroup.Item>
                                </Hint>
                            )
                            if (!custom) return <span key={zone}>{chip}</span>
                            return (
                                <DeletableRow
                                    key={custom.id}
                                    title={label}
                                    rowRef={flip.ref(value)}
                                    onDelete={() => deleteZone(zone, custom)}
                                    showsTrash={showsTrash(value)}
                                    className={cn('max-w-full', appearClass)}
                                    buttonClassName="right-1 size-6"
                                >
                                    {chip}
                                </DeletableRow>
                            )
                        })}
                    </ToggleGroup.Root>
                    <div className="flex gap-1.5">
                        <Hint label={addZoneLockedReason}>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-disabled={addZoneLockedReason !== null}
                                className={cn(
                                    'flex-1',
                                    addZoneLockedReason && lockedButtonClass,
                                )}
                                onClick={() => {
                                    if (addZoneLockedReason) return
                                    flip.measure()
                                    onAddZone()
                                }}
                            >
                                <IconPlus data-icon="inline-start" />
                                Add custom zone
                            </Button>
                        </Hint>
                        {part && typesButtons('customZones', 'outline')}
                    </div>
                    {part && notice('customZones')}
                </div>
            )}
        </div>
    )
}

/** Leaves room before it for the row's trash can */
function HeightBox({ height }: { height: Height }) {
    return (
        <span className="ml-auto flex shrink-0 flex-col items-center gap-0.5 pl-6">
            <span className="pl-[0.15em] font-heading text-[8px] leading-none tracking-[0.15em] text-muted-foreground uppercase">
                Height
            </span>{' '}
            <Hint label="Height">
                <span className="min-w-9 border px-1 text-center font-heading text-sm leading-5 font-semibold text-foreground">
                    {heightLabel(height)}
                </span>
            </Hint>
        </span>
    )
}

/** Where an object dragged here from the map would go */
function DropArea({ newType }: { newType: TypeFromObject }) {
    const { shape, color } = newType
    const canAdd = 'add' in newType
    function text(): string {
        if ('add' in newType) return 'Drop to add as an object type'
        return 'match' in newType
            ? `Matches ${titleOf(newType.match)}`
            : newType.lockedReason
    }
    return (
        <div
            // At the end of a long list, it can be out of view
            ref={(node) => node?.scrollIntoView({ block: 'nearest' })}
            data-testid="drop-area"
            className={cn(
                'flex flex-col items-center gap-1 border border-dashed px-3 py-2.5 text-center text-sm',
                canAdd
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-muted-foreground text-muted-foreground',
            )}
        >
            {text()}
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <span style={{ color: solidColor(color) }}>
                    <CustomShapeIcon {...shape} />
                </span>
                {footprintLabel(shape.kind, shape)}
            </span>
        </div>
    )
}

type DeletableRowProps = {
    title: string
    rowRef: (node: HTMLElement | null) => void
    onDelete: () => void
    /** All the time, not only while the mouse or keyboard is on the row */
    showsTrash: boolean
    className?: string
    buttonClassName?: string
    /** The button that picks this row */
    children: ReactNode
}

/** A row with a trash can that shows while the mouse or keyboard is on it. Delete does the same */
function DeletableRow({
    title,
    rowRef,
    onDelete,
    showsTrash,
    className,
    buttonClassName,
    children,
}: DeletableRowProps) {
    return (
        <div
            ref={rowRef}
            onKeyDown={(event: KeyboardEvent) => {
                if (!isDeleteKey(event.key)) return
                event.preventDefault()
                onDelete()
            }}
            className={cn('group/row relative', className)}
        >
            {children}
            <TrashButton
                label={`Delete ${title}`}
                onClick={onDelete}
                className={cn(
                    'absolute top-1/2 right-2 -translate-y-1/2',
                    !showsTrash &&
                        'invisible group-hover/row:visible group-has-focus-visible/row:visible',
                    buttonClassName,
                )}
            />
        </div>
    )
}
