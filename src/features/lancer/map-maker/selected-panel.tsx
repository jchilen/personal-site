import {
    useEffect,
    useRef,
    type ReactNode,
    type Ref,
    type RefObject,
} from 'react'
import {
    IconCopy,
    IconLayersUnion,
    IconPlus,
    IconScissors,
    IconTrash,
} from '@tabler/icons-react'
import { cn } from 'cn'
import { EffectToggle } from '@/components/effect-toggle'
import { lockedButtonClass, lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { PanelHeader } from '@/components/panel-header'
import { Button } from '@/components/ui/button'
import { BorderField } from './border-field'
import { zonesWithoutRoom, type MapCopy } from './clipboard'
import { canTurn, shapeFrom, turnAngle } from './custom-shapes'
import { HeightField } from './height-field'
import { shortcutLabel } from './input-mapping'
import { LOCK_REASONS } from './lock-reasons'
import {
    MAX_CUSTOM_ZONE_TYPES,
    type CustomZoneType,
    type LegendType,
    type MapDoc,
} from './map-state'
import {
    autoName,
    rotationNotes,
    titleOf,
    severalInText,
    tileCount,
} from './map-text'
import { recolor, REMOVAL_COLOR } from './palette'
import { RotateField } from './rotate-field'
import type { Selected } from './selection'
import { SidePanel } from './side-panel'
import { SelectedSwatch, TypeSwatch, ZoneSwatch } from './swatches'
import {
    canTurnType,
    customShapeFor,
    editableShape,
    pickedSize,
    typeTurns,
    zoneFootprint,
} from './tools'
import { TitleField } from './title-field'
import { ColorField, FootprintField } from './type-fields'
import type { MapEditor } from './use-map-editor'
import { PanPad, ZoomControls } from './view-controls'
import type { Viewport } from './viewport-store'
import {
    customZoneKey,
    isBuiltInZone,
    parseCustomZoneKey,
    zoneLook,
    type ZoneKey,
} from './zones'

export type SelectedDetailsProps = {
    doc: MapDoc
    editor: MapEditor
    nameRef: RefObject<HTMLTextAreaElement | null>
    deleteTypeRef: Ref<HTMLButtonElement>
    /** With "Add to selection", since phones have no Ctrl or Shift */
    phoneLayout?: boolean
    onCopySelected: () => void
    onCutSelected: () => void
    onMergeSelected: () => void
    onApplyRotation: () => void
    onDropRotation: () => void
    onAddNewType: () => void
    onDeleteSelected: () => void
    /** Opens the editor for a type's own footprint */
    onEditShape: (type: LegendType) => void
    onDeleteLegendType: (type: LegendType) => void
    onDeleteCustomZone: (type: CustomZoneType) => void
}

type SelectedPanelProps = Omit<SelectedDetailsProps, 'doc'> & {
    doc: MapDoc | null
    viewport: Viewport
}

export function SelectedPanel({
    doc,
    viewport,
    ...details
}: SelectedPanelProps) {
    const hasMap = doc !== null
    return (
        <SidePanel>
            <PanelHeader label="Selected" />
            {/* Only this part scrolls, so the pan pad and zoom are always in reach. The padding leaves
                room for focus outlines, which it would cut off */}
            <div className="-my-1 flex min-h-12 flex-1 flex-col overflow-y-auto px-(--card-spacing) py-1">
                {doc ? (
                    <SelectedDetails doc={doc} {...details} />
                ) : (
                    <NothingSelected />
                )}
            </div>
            <div className="flex shrink-0 flex-col items-center gap-2 border-t pt-3 short-desktop:gap-1 short-desktop:pt-1.5">
                <PanPad viewport={viewport} hasMap={hasMap} />
                <ZoomControls viewport={viewport} hasMap={hasMap} />
            </div>
        </SidePanel>
    )
}

function NothingSelected() {
    return <p className="text-muted-foreground">Nothing selected</p>
}

/** What's selected on the map, or else the brush, with everything about it that can be changed */
export function SelectedDetails(props: SelectedDetailsProps) {
    const { doc, editor, onDeleteCustomZone, onDeleteLegendType } = props
    const { brush, selected, panel, pasting } = editor
    if (panel === 'selection') {
        return <SelectionDetails {...props} selected={selected} />
    }
    if (panel === 'pasting' && pasting) {
        return <PastingDetails {...props} copy={pasting} />
    }
    if (panel === 'nothing' || !brush) return <NothingSelected />
    if (brush.layer === 'object') {
        const { type } = brush
        return (
            <LegendTypeDetails
                {...props}
                key={type.id}
                type={type}
                onDelete={() => onDeleteLegendType(type)}
            />
        )
    }
    const { zone } = brush
    const custom = doc.customZoneTypes.find(
        (type) => customZoneKey(type) === zone,
    )
    return (
        <ZoneTypeDetails
            {...props}
            key={custom?.id ?? zone}
            zone={zone}
            custom={custom}
            onDelete={() => custom && onDeleteCustomZone(custom)}
        />
    )
}

function Details({ children }: { children: ReactNode }) {
    return (
        <div
            className={cn(
                'flex animate-in flex-col gap-2 duration-200 fade-in-0 short-desktop:gap-0.75',
                reducedMotionClass,
            )}
        >
            {children}
        </div>
    )
}

type HeadingProps = {
    swatch?: ReactNode
    /** What it's called, as text or a field to change it in */
    title: ReactNode
    /** What it is, or something to know about it */
    note?: string
}

function Heading({ swatch, title, note }: HeadingProps) {
    return (
        <div className="flex items-center gap-3">
            {swatch}
            <div className="min-w-0">
                {typeof title === 'string' ? (
                    <h3 className="font-heading leading-tight font-semibold wrap-break-word">
                        {title}
                    </h3>
                ) : (
                    title
                )}
                {note && (
                    <p className="text-[11px] wrap-break-word text-muted-foreground">
                        {note}
                    </p>
                )}
            </div>
        </div>
    )
}

/** A built-in zone's name, which can't be changed */
function LockedTitle({ children }: { children: string }) {
    return (
        <h3 className="font-heading leading-tight font-semibold wrap-break-word">
            <Hint label={LOCK_REASONS.builtInZone}>
                <button
                    type="button"
                    aria-disabled
                    className={cn(lockedClass, 'px-1 text-left')}
                >
                    {children}
                </button>
            </Hint>
        </h3>
    )
}

function PastingDetails({
    doc,
    copy,
    phoneLayout,
}: SelectedDetailsProps & { copy: MapCopy }) {
    const hasNoRoom = zonesWithoutRoom(doc, copy.zones.keys()).length > 0
    return (
        <Details>
            <Heading
                title={`Pasting ${copy.title}`}
                note={
                    phoneLayout
                        ? 'Pick another tool to stop.'
                        : 'Press Esc to stop.'
                }
            />
            {hasNoRoom && (
                <p className="text-sm">{LOCK_REASONS.mapZonesFull}.</p>
            )}
        </Details>
    )
}

const MERGE_REASONS = {
    look: LOCK_REASONS.mergeLooks,
    name: LOCK_REASONS.mergeNames,
}

function CopyAndCut({
    editor: { merge },
    onCopySelected,
    onCutSelected,
    onMergeSelected,
    phoneLayout,
}: SelectedDetailsProps) {
    const hint = (does: string, key: string): string =>
        phoneLayout ? does : `${does} (${shortcutLabel(key)})`
    const buttonClass = cn(
        'h-8 short-desktop:h-7',
        // All three just fit in the panel
        merge
            ? 'flex-auto gap-1 px-1 has-data-[icon=inline-start]:pl-1'
            : 'flex-1',
    )
    const mergeReason = merge?.differ ? MERGE_REASONS[merge.differ] : null
    return (
        <div className={cn('flex', merge ? 'gap-1' : 'gap-2')}>
            <Hint label={hint('Copy, then place with Stamp', 'C')}>
                <Button
                    type="button"
                    variant="outline"
                    onClick={onCopySelected}
                    className={buttonClass}
                >
                    <IconCopy data-icon="inline-start" />
                    Copy
                </Button>
            </Hint>
            <Hint label={hint('Cut, then place with Stamp', 'X')}>
                <Button
                    type="button"
                    variant="outline"
                    onClick={onCutSelected}
                    className={buttonClass}
                >
                    <IconScissors data-icon="inline-start" />
                    Cut
                </Button>
            </Hint>
            {merge && (
                <Hint label={mergeReason ?? 'Merge into one object'}>
                    <Button
                        type="button"
                        variant="outline"
                        aria-disabled={mergeReason !== null}
                        onClick={() => {
                            if (!mergeReason) onMergeSelected()
                        }}
                        className={cn(
                            buttonClass,
                            mergeReason && lockedButtonClass,
                        )}
                    >
                        <IconLayersUnion data-icon="inline-start" />
                        Merge
                    </Button>
                </Hint>
            )}
        </div>
    )
}

/** What turning the object would do, and the buttons that decide it */
function RotationActions({
    rotating: { rotation, turned },
    phoneLayout,
    onApplyRotation,
    onDropRotation,
}: SelectedDetailsProps & {
    rotating: NonNullable<MapEditor['rotating']>
}) {
    const { replaces, loses } = rotationNotes(rotation, turned)
    return (
        <div
            className={cn(
                'flex flex-col gap-2 py-1',
                // In a short panel, it covers the color and border instead of being out of view
                !phoneLayout && 'sticky -bottom-1 bg-card',
            )}
        >
            {replaces && (
                <OutcomeNote color={turned.warning}>{replaces}</OutcomeNote>
            )}
            {loses && <OutcomeNote color={REMOVAL_COLOR}>{loses}</OutcomeNote>}
            <div className="flex gap-2">
                <Button
                    type="button"
                    variant="outline"
                    onClick={onDropRotation}
                    className="h-8 flex-1 short-desktop:h-7"
                >
                    Cancel
                </Button>
                <Button
                    type="button"
                    onClick={onApplyRotation}
                    className="h-8 flex-1 short-desktop:h-7"
                >
                    Apply
                </Button>
            </div>
        </div>
    )
}

/** In the same color as the part of the preview it's about, or close to it where that's hard to read */
function OutcomeNote({ color, children }: { color: string; children: string }) {
    return (
        <p
            style={{ '--note': color }}
            className="text-sm text-[color-mix(in_oklab,var(--note),black_45%)] dark:text-(--note)"
        >
            {children}
        </p>
    )
}

type DeleteButtonProps = {
    label: string
    onClick: () => void
    buttonRef?: Ref<HTMLButtonElement>
}

function DeleteButton({ label, onClick, buttonRef }: DeleteButtonProps) {
    return (
        <Button
            ref={buttonRef}
            type="button"
            variant="destructive"
            onClick={onClick}
            className="h-8 short-desktop:h-7"
        >
            <IconTrash data-icon="inline-start" />
            {label}
        </Button>
    )
}

type TypeDetailsProps = SelectedDetailsProps & { onDelete: () => void }

function LegendTypeDetails({
    doc,
    editor,
    type,
    nameRef,
    deleteTypeRef,
    onEditShape,
    onDelete,
}: TypeDetailsProps & { type: LegendType }) {
    const { kind } = doc.grid
    const turns = canTurnType(kind, type)
    const edit = (changes: Partial<LegendType>, run?: number): void =>
        editor.editLegendType(type, changes, run)
    return (
        <Details>
            <Heading
                swatch={
                    <TypeSwatch kind={kind} type={type} className="size-7" />
                }
                title={
                    <TitleField
                        inputRef={nameRef}
                        name={type.name ?? ''}
                        autoName={autoName(type)}
                        onRename={(name) => edit({ name })}
                    />
                }
                note="Changes apply to new objects only."
            />
            <HeightField
                heights={[type.height]}
                onEdit={(change) => editor.editLegendHeight(type, change)}
            />
            <FootprintField
                kind={kind}
                size={pickedSize(kind, type)}
                onChange={(footprint) =>
                    edit({ footprint, rotation: undefined })
                }
                custom={{
                    shape: customShapeFor(kind, type)
                        ? editableShape(kind, type)
                        : null,
                    onEdit: () => onEditShape(type),
                }}
            />
            <RotateField
                angle={turns ? typeTurns(kind, type) * turnAngle(kind) : 0}
                canTurn={turns}
                onTurn={(by) => editor.turnLegendType(type, by)}
            />
            <ColorField
                layer="object"
                eyedropper={editor.eyedropper}
                colors={[type.color]}
                onChange={(change, run) =>
                    edit({ color: recolor(type.color, change) }, run)
                }
            />
            <BorderField
                border={type.border}
                color={type.color}
                eyedropper={editor.eyedropper}
                onChange={(border, run) => edit({ border }, run)}
            />
            <DeleteButton
                buttonRef={deleteTypeRef}
                label="Delete type"
                onClick={onDelete}
            />
        </Details>
    )
}

function ZoneTypeDetails({
    doc,
    editor,
    zone,
    custom,
    nameRef,
    deleteTypeRef,
    onDelete,
}: TypeDetailsProps & { zone: ZoneKey; custom?: CustomZoneType }) {
    const size = zoneFootprint(doc, zone)
    return (
        <Details>
            <Heading
                swatch={<ZoneSwatch kind={doc.grid.kind} zone={zone} />}
                title={
                    custom ? (
                        <TitleField
                            inputRef={nameRef}
                            name={custom.name}
                            onRename={(name) =>
                                editor.editCustomZone(custom, { name })
                            }
                        />
                    ) : (
                        <LockedTitle>{zoneLook(zone).name}</LockedTitle>
                    )
                }
            />
            <FootprintField
                kind={doc.grid.kind}
                size={size}
                onChange={(stampSize) => {
                    if (custom) editor.editCustomZone(custom, { stampSize })
                    else if (isBuiltInZone(zone)) {
                        editor.setZoneStampSize(zone, stampSize)
                    }
                }}
            />
            {custom && (
                <>
                    <ColorField
                        layer="zone"
                        eyedropper={editor.eyedropper}
                        colors={[custom.color]}
                        onChange={(change, run) =>
                            editor.editCustomZone(
                                custom,
                                { color: recolor(custom.color, change) },
                                run,
                            )
                        }
                    />
                    <DeleteButton
                        buttonRef={deleteTypeRef}
                        label="Delete type"
                        onClick={onDelete}
                    />
                </>
            )}
        </Details>
    )
}

type SelectionDetailsProps = SelectedDetailsProps & {
    selected: readonly Selected[]
}

function SelectionDetails(props: SelectionDetailsProps) {
    const { selected } = props
    if (selected.length > 1) return <SeveralDetails {...props} />
    const [only] = selected
    const [firstTile] = only.cells
    // Starts over for another thing, but not when this one's name or color changes
    const key = `${only.thing.layer} ${firstTile}`
    return only.isWhole ? (
        <WholeDetails {...props} key={key} />
    ) : (
        <TilesDetails {...props} key={key} />
    )
}

/** Phones only, under what's selected */
function AddToSelection({
    editor: { isAdding, setIsAdding },
    phoneLayout,
}: SelectedDetailsProps) {
    if (!phoneLayout) return null
    return (
        <EffectToggle
            label="Add to selection"
            pressed={isAdding}
            onChange={setIsAdding}
        />
    )
}

function SeveralDetails(props: SelectionDetailsProps) {
    const { editor, selected, onDeleteSelected } = props
    const objects = selected.flatMap(({ thing }) =>
        thing.layer === 'object' ? thing.object : [],
    )
    const text = severalInText(selected)
    const areWhole = selected.every(({ isWhole }) => isWhole)

    function deleteLabel(): string {
        if (!areWhole) return 'Delete tiles'
        if (objects.length === selected.length) return 'Delete objects'
        return objects.length === 0 ? 'Delete zones' : 'Delete all'
    }

    return (
        <Details>
            <Heading title={`${text} selected`} />
            <AddToSelection {...props} />
            {areWhole && objects.length > 0 && (
                <>
                    <HeightField
                        heights={objects.map(({ height }) => height)}
                        onEdit={editor.editSelectedHeights}
                    />
                    <ColorField
                        layer="object"
                        eyedropper={editor.eyedropper}
                        colors={objects.map(({ color }) => color)}
                        onChange={(change, run) =>
                            editor.editSelected(change, run)
                        }
                    />
                </>
            )}
            <CopyAndCut {...props} />
            <DeleteButton label={deleteLabel()} onClick={onDeleteSelected} />
        </Details>
    )
}

function TilesDetails(props: SelectionDetailsProps) {
    const { doc, selected, onDeleteSelected } = props
    const [only] = selected
    const { thing, cells } = only
    return (
        <Details>
            <Heading
                swatch={<SelectedSwatch size={doc.grid} selected={only} />}
                title={`${tileCount(cells.size)} selected`}
                note={
                    thing.layer === 'object'
                        ? titleOf(thing.object)
                        : zoneLook(thing.zone).name
                }
            />
            <AddToSelection {...props} />
            <CopyAndCut {...props} />
            <DeleteButton
                label={cells.size === 1 ? 'Delete tile' : 'Delete tiles'}
                onClick={onDeleteSelected}
            />
        </Details>
    )
}

function WholeDetails(props: SelectionDetailsProps) {
    const { doc, editor, selected, phoneLayout } = props
    const { onDeleteSelected, onApplyRotation } = props
    const [only] = selected
    const { thing } = only
    const { rotating } = editor
    const rotateRef = useRef<HTMLDivElement>(null)
    // Half of a phone's drawer only has room for this and what comes under it. Only when it starts, so
    // the arrows stay put under a finger that keeps tapping
    const needsRoom = phoneLayout && rotating !== null
    useEffect(() => {
        if (needsRoom) rotateRef.current?.scrollIntoView({ block: 'start' })
    }, [needsRoom])
    const swatch = <SelectedSwatch size={doc.grid} selected={only} />

    if (thing.layer === 'object') {
        const { object } = thing
        return (
            <Details>
                <Heading
                    swatch={swatch}
                    title={
                        <TitleField
                            name={object.name ?? ''}
                            autoName={autoName(object)}
                            onRename={(name, run) =>
                                editor.editSelected({ name }, run)
                            }
                        />
                    }
                    note="Placed object"
                />
                <AddToSelection {...props} />
                <HeightField
                    heights={[object.height]}
                    onEdit={editor.editSelectedHeights}
                />
                <div ref={rotateRef} className="scroll-mt-2">
                    <RotateField
                        angle={rotating?.angle ?? 0}
                        canTurn={canTurn(
                            shapeFrom(doc.grid.kind, object.cells),
                        )}
                        onTurn={editor.turn}
                        onApply={rotating ? onApplyRotation : undefined}
                    />
                </div>
                {rotating && phoneLayout && (
                    <RotationActions {...props} rotating={rotating} />
                )}
                <ColorField
                    layer="object"
                    eyedropper={editor.eyedropper}
                    colors={[object.color]}
                    onChange={(change, run) => editor.editSelected(change, run)}
                />
                <BorderField
                    border={object.border}
                    color={object.color}
                    eyedropper={editor.eyedropper}
                    onChange={(border, run) =>
                        editor.editSelected({ border }, run)
                    }
                />
                {!rotating && <CopyAndCut {...props} />}
                {rotating && !phoneLayout && (
                    <RotationActions {...props} rotating={rotating} />
                )}
                <AddToObjects {...props} />
                <DeleteButton
                    label="Delete object"
                    onClick={onDeleteSelected}
                />
            </Details>
        )
    }

    const { zone } = thing
    const custom = parseCustomZoneKey(zone)
    return (
        <Details>
            <Heading
                swatch={swatch}
                title={
                    custom ? (
                        <TitleField
                            name={custom.name}
                            onRename={(name, run) =>
                                editor.editSelected({ name }, run)
                            }
                        />
                    ) : (
                        <LockedTitle>{zoneLook(zone).name}</LockedTitle>
                    )
                }
            />
            <AddToSelection {...props} />
            {custom && (
                <>
                    <ColorField
                        layer="zone"
                        eyedropper={editor.eyedropper}
                        colors={[custom.color]}
                        onChange={(change, run) =>
                            editor.editSelected(change, run)
                        }
                    />
                    <AddToZonesButton
                        lockedReason={addToZonesLockedReason(
                            doc.customZoneTypes,
                            zone,
                        )}
                        onClick={() => editor.addToZones(zone)}
                    />
                </>
            )}
            <CopyAndCut {...props} />
            <DeleteButton label="Delete zone" onClick={onDeleteSelected} />
        </Details>
    )
}

/** Makes a type from the object, unless there's one just like it */
function AddToObjects({
    editor: { newType },
    onAddNewType,
}: SelectedDetailsProps) {
    if (!newType) return null
    if ('match' in newType) {
        return (
            <p className="text-sm text-muted-foreground">
                Matches {titleOf(newType.match)}
            </p>
        )
    }
    const lockedReason = 'lockedReason' in newType ? newType.lockedReason : null
    return (
        <Hint label={lockedReason ?? 'Add this shape to Objects'}>
            <Button
                type="button"
                variant="outline"
                aria-disabled={lockedReason !== null}
                onClick={() => {
                    if (!lockedReason) onAddNewType()
                }}
                className={cn(
                    'h-8 short-desktop:h-7',
                    lockedReason && lockedButtonClass,
                )}
            >
                <IconPlus data-icon="inline-start" />
                Add custom object
            </Button>
        </Hint>
    )
}

function addToZonesLockedReason(
    types: readonly CustomZoneType[],
    zone: ZoneKey,
): string | null {
    if (types.some((type) => customZoneKey(type) === zone))
        return LOCK_REASONS.alreadyInZones
    return types.length >= MAX_CUSTOM_ZONE_TYPES ? LOCK_REASONS.zonesFull : null
}

function AddToZonesButton({
    lockedReason,
    onClick,
}: {
    lockedReason: string | null
    onClick: () => void
}) {
    const isLocked = lockedReason !== null
    return (
        <Hint label={lockedReason}>
            <Button
                type="button"
                variant="outline"
                aria-disabled={isLocked}
                onClick={() => {
                    if (!isLocked) onClick()
                }}
                className={cn('h-8', isLocked && lockedButtonClass)}
            >
                <IconPlus data-icon="inline-start" />
                Add to zones
            </Button>
        </Hint>
    )
}
