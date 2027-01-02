import {
    lazy,
    Suspense,
    useRef,
    useState,
    type ChangeEvent,
    type RefObject,
} from 'react'
import { IconUpload } from '@tabler/icons-react'
import { flatCardClass } from '@/components/card-styles'
import { CategoryBar } from '@/components/category-bar'
import { Eyebrow } from '@/components/eyebrow'
import { glideClass } from '@/components/motion-styles'
import { ModeToggle } from '@/components/mode-toggle'
import { SectionTitle } from '@/components/section-title'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useFocusAfterRender } from '@/hooks/use-focus-after-render'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from 'cn'
import { dismissBackup } from './autosave'
import { BrushBar } from './brush-bar'
import { BrushPicker, type TypesNotice } from './brush-picker'
import { PEEK, TALL, type DrawerTab } from './drawer'
import { ExportDialog } from './export-dialog'
import {
    objectTypesToAdd,
    setObjectTypesToAdd,
    setZoneTypesToAdd,
    zoneTypesToAdd,
    type TypesToAdd,
} from './legend'
import { LeaveDialog } from './leave-dialog'
import { LOCK_REASONS } from './lock-reasons'
import {
    LoadErrorDialog,
    NewMapDialog,
    ResetLegendDialog,
    SettingsDialog,
} from './map-dialogs'
import { MapHelp } from './map-help'
import { MapName, type MapNameProps } from './map-name'
import {
    downloadMap,
    downloadTypesText,
    readSavedFile,
    typesText,
} from './map-file'
import { LegendZonesPanel } from './map-panels'
import {
    hasContent,
    sameShape,
    type CustomZoneType,
    type GridSize,
    type LegendType,
    type MapDoc,
} from './map-state'
import { addedTypesText, loadProblem, type TypesKind } from './map-text'
import { DesktopToolbar, PhoneToolbar } from './map-toolbar'
import { MapView } from './map-view'
import { NewMapForm } from './new-map-form'
import type { MapSettings } from './page-settings'
import { loadMapSettings, storeMapSettings } from './page-settings-storage'
import { RejectedMapNotice } from './rejected-map-notice'
import {
    parseFile,
    type FileKind,
    type ObjectType,
    type ZoneType,
} from './saved-map'
import { DESKTOP_QUERY, SIDEWAYS_QUERY } from './screen-sizes'
import { PhoneDrawer } from './phone-drawer'
import { SaveFailedNotice } from './save-failed-notice'
import { notSavingWarning, refusedText } from './saved-text'
import { SavedMapsDialog } from './saved-maps-dialog'
import { isUntitled, savingStatus, type SavedMapEntry } from './saved-maps'
import { readMapText } from './saved-maps-storage'
import type { SaveResult } from './saved-maps-store'
import { SavedSetsDialog } from './saved-sets-dialog'
import type { SavedSet } from './saved-sets-storage'
import { SelectedDetails, SelectedPanel } from './selected-panel'
import { ShapeDialog } from './shape-dialog'
import { EraserSizes, ToolButtons } from './toolbar-parts'
import { editableShape } from './tools'
import { useEyedropper } from './use-eyedropper'
import { useMapEditor } from './use-map-editor'
import { useMapState } from './use-map-state'
import { usePageKeys } from './use-page-keys'
import { useSavedMaps } from './use-saved-maps'
import { ZoomPopover } from './view-controls'
import { Viewport } from './viewport-store'

// Its number boxes are a big download, so it waits until it's opened
const ResizeDialog = lazy(async () => ({
    default: (await import('./resize-dialog')).ResizeDialog,
}))

const ERASER_STRIP_HEIGHT = 56

/** Types from a file, which only has the ones it's for unless it's a whole map */
type LoadedTypes = {
    legend?: readonly ObjectType[]
    customZoneTypes?: readonly ZoneType[]
}

/** A map to open, with its ID if it's one of the saved ones */
type LoadedMap = { doc: MapDoc; id?: string }

type OpenDialog =
    | 'newMap'
    | 'saved'
    | 'savedTypes'
    | 'leave'
    | 'loadError'
    | 'settings'
    | 'resetLegend'
    | 'resize'
    | 'export'
    | 'help'
    | 'shape'

export function MapMakerPage() {
    const { state, dispatch, openId, replaceMap, movedAside } = useMapState()
    const [noticeIsOpen, setNoticeIsOpen] = useState(movedAside !== null)
    const { doc, history } = state
    const { saved, status, maps, isUnreadable, hasFailed, showsFailure } =
        useSavedMaps(openId, doc)
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const isShort = useMediaQuery(SIDEWAYS_QUERY)
    const isSideways = !isDesktop && isShort
    const [settings, setSettings] = useState(loadMapSettings)
    const editor = useMapEditor(state, dispatch, {
        hasAddToggle: !isDesktop,
        merging: settings.merging,
    })
    const isPickingColor = useEyedropper(editor.eyedropper)
    const showRulers = settings.rulers ?? isDesktop
    const [viewport] = useState(() => new Viewport())
    // Counts the maps opened, so each one starts fitted, with no ruler numbers highlighted
    const [mapNumber, setMapNumber] = useState(0)

    const [dialog, setDialog] = useState<OpenDialog | null>(null)
    // Kept once it's been opened, so it can fade out
    const [resizeWasOpened, setResizeWasOpened] = useState(false)
    // Why the open map isn't saved, while asking what to do about that, and the map to go to after.
    // Without one, it's on to making a new one. Kept while the question fades out
    const [leaving, setLeaving] = useState<{
        reason: SaveResult
        next: LoadedMap | null
    } | null>(null)

    // The type whose footprint is being drawn. Kept while the dialog fades out
    const [shapeType, setShapeType] = useState<LegendType | null>(null)

    // Which saved sets to show. Kept while their window fades out
    const [savedKind, setSavedKind] = useState<TypesKind>('objectTypes')

    // Kept while the message fades out
    const [loadError, setLoadError] = useState('')
    const [typesNotice, setTypesNotice] = useState<TypesNotice | null>(null)

    const [drawer, setDrawer] = useState<{
        isOpen: boolean
        tab: DrawerTab
        height: number
    }>({ isOpen: false, tab: 'legend', height: PEEK })

    const filePickerRef = useRef<HTMLInputElement>(null)
    // What the file being picked is for
    const wantedFile = useRef<FileKind>('map')
    const mapRef = useRef<HTMLDivElement>(null)
    const legendRef = useRef<HTMLDivElement>(null)
    const formTitleRef = useRef<HTMLElement>(null)
    const nameRef = useRef<HTMLTextAreaElement>(null)
    const deleteTypeRef = useRef<HTMLButtonElement>(null)
    const brushBarRef = useRef<HTMLButtonElement>(null)
    const drawerTabRef = useRef<HTMLButtonElement>(null)
    // Where focus goes once every dialog has closed: whatever opened the first one
    const returnFocusTo = useRef<HTMLElement | null>(null)
    const focusAfterRender = useFocusAfterRender()

    function openDialog(next: OpenDialog): void {
        if (dialog === null && document.activeElement instanceof HTMLElement) {
            returnFocusTo.current = document.activeElement
        }
        setDialog(next)
    }

    // Making or loading a map ends at the map
    function finishAtMap(): void {
        returnFocusTo.current = null
        editor.reset()
        changeDrawer({ isOpen: false })
        setTypesNotice(null)
        focusAfterRender(() => mapRef.current)
        setMapNumber((number) => number + 1)
        setDialog(null)
    }

    const dialogProps = {
        onClose: () => setDialog(null),
        onCloseAutoFocus: (event: Event) => {
            event.preventDefault()
            // One dialog can lead straight to another, which takes the focus itself
            if (dialog !== null) return
            const target = returnFocusTo.current ?? mapRef.current
            target?.focus()
        },
    }

    function startNewMap(): void {
        // With no map, the form is already on the page
        if (!doc) return formTitleRef.current?.focus()
        void leaveMap(null)
    }

    /** Goes on to a loaded map, or to making a new one, unless the open map would be lost */
    async function leaveMap(next: LoadedMap | null): Promise<void> {
        const isBlank = doc && isUntitled(doc.name) && !hasContent(doc)
        if (doc && !isBlank) {
            const reason = await saved.saveNow(openId, doc)
            if (reason.kind !== 'saving') {
                setLeaving({ reason, next })
                return openDialog('leave')
            }
        }
        goTo(next)
    }

    async function saveAndLeave(
        current: MapDoc,
        name: string,
        next: LoadedMap | null,
    ): Promise<SaveResult> {
        const result = await saved.saveNow(openId, { ...current, name })
        if (result.kind === 'saving') {
            renameMap(name)
            goTo(next)
        }
        return result
    }

    function goTo(next: LoadedMap | null): void {
        if (next) loadMap(next)
        else openDialog('newMap')
    }

    function createMap(grid: GridSize): void {
        replaceMap({ type: 'newMap', grid })
        finishAtMap()
    }

    function loadMap({ doc: next, id }: LoadedMap): void {
        replaceMap({ type: 'loadMap', doc: next }, id)
        editor.pickBrush(null)
        finishAtMap()
    }

    function renameMap(name: string): void {
        dispatch({ type: 'renameMap', name })
    }

    /** Adds the types from a file that aren't here yet, and says so */
    function addTypes(
        current: MapDoc,
        kind: TypesKind,
        { legend = [], customZoneTypes = [] }: LoadedTypes,
    ): void {
        if (kind === 'objectTypes')
            addObjectTypes(objectTypesToAdd(current.legend, legend))
        else
            addZoneTypes(
                zoneTypesToAdd(current.customZoneTypes, customZoneTypes),
            )
    }

    /** Adds the types from a saved set, and closes the window to show them */
    function addSet(current: MapDoc, set: SavedSet): void {
        if (set.kind === 'objectTypes')
            addObjectTypes(setObjectTypesToAdd(current.legend, set.types))
        else addZoneTypes(setZoneTypesToAdd(current.customZoneTypes, set.types))
        setDialog(null)
    }

    function addObjectTypes(types: TypesToAdd<LegendType>): void {
        dispatch({ type: 'addLegendTypes', types: types.added })
        showTypesNotice('objectTypes', addedTypesText('objectTypes', types))
    }

    function addZoneTypes(types: TypesToAdd<CustomZoneType>): void {
        dispatch({ type: 'addCustomZoneTypes', types: types.added })
        showTypesNotice('customZones', addedTypesText('customZones', types))
    }

    function showTypesNotice(kind: TypesKind, text: string): void {
        setTypesNotice((last) => ({ id: (last?.id ?? 0) + 1, kind, text }))
    }

    async function handleFile(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        const wanted = wantedFile.current
        const loaded = await readSavedFile(file)
        // Cleared, so picking the same file again still counts as a change
        input.value = ''
        if (doc && wanted !== 'map') {
            // A whole map has types too
            if (loaded.kind === 'map') return addTypes(doc, wanted, loaded.doc)
            if (loaded.kind === 'objectTypes' && loaded.kind === wanted)
                return addTypes(doc, wanted, { legend: loaded.types })
            if (loaded.kind === 'customZones' && loaded.kind === wanted)
                return addTypes(doc, wanted, { customZoneTypes: loaded.types })
        }
        if (wanted !== 'map' || loaded.kind !== 'map') {
            return showLoadError(loadProblem(loaded, wanted, doc !== null))
        }
        void leaveMap({ doc: loaded.doc })
    }

    async function openSaved({ id, name }: SavedMapEntry): Promise<void> {
        const text = await readMapText(id).catch(() => null)
        if (text === null) return showLoadError(refusedText('open', name))
        const file = parseFile(text)
        if (file.kind === 'map') return leaveMap({ doc: file.doc, id })
        showLoadError(loadProblem(file, 'map', doc !== null))
    }

    function showLoadError(message: string): void {
        setLoadError(message)
        openDialog('loadError')
    }

    function changeSettings(changes: Partial<MapSettings>): void {
        const next = { ...settings, ...changes }
        setSettings(next)
        storeMapSettings(next)
    }

    function changeDrawer(changes: Partial<typeof drawer>): void {
        setDrawer((last) => ({ ...last, ...changes }))
    }

    function addZone(): void {
        editor.addCustomZone()
        // Where the phone layout has its name
        changeDrawer({ tab: 'selected' })
        focusAfterRender(() => nameRef.current)
    }

    /** Deletes a type from its own button, then stays on the next type's */
    function deleteType(remove: () => void): void {
        remove()
        focusAfterRender(
            () =>
                // Built-in zones have no such button, so go to the brush itself
                deleteTypeRef.current ??
                document.querySelector<HTMLElement>(
                    '[aria-label="Brush"] [aria-checked="true"]',
                ) ??
                drawerTabRef.current,
        )
    }

    /** Where focus goes when the selection's own controls go away */
    function focusAfterSelection(): HTMLElement | null {
        return isDesktop ? mapRef.current : drawerTabRef.current
    }

    /** From the keyboard, focus only moves if what had it goes away */
    function keepFocus(change: () => void): void {
        const { activeElement } = document
        change()
        focusAfterRender(() =>
            activeElement instanceof HTMLElement && activeElement.isConnected
                ? activeElement
                : focusAfterSelection(),
        )
    }

    function withKeys(copyOrCut: () => void): void {
        if (editor.selected.length > 0) keepFocus(copyOrCut)
    }

    function travel(direction: 'undo' | 'redo'): void {
        const steps = direction === 'undo' ? history.past : history.future
        if (steps.length === 0 || editor.isMidStroke()) return
        // It says what a file added, which this can take away
        setTypesNotice(null)
        keepFocus(editor[direction])
    }

    function pickFile(wanted: FileKind): void {
        wantedFile.current = wanted
        filePickerRef.current?.click()
    }

    const { brush } = editor
    const drawerIsOpen = !isDesktop && drawer.isOpen && doc !== null
    // While a color is picked from the map, the drawer is out of the way
    const drawerIsShown = drawerIsOpen && !isPickingColor
    // It covers whatever is behind it, so nothing there should take focus
    const drawerIsTall = drawerIsShown && drawer.height === TALL
    const eraserStrip =
        !isDesktop &&
        doc &&
        editor.tool === 'erase' &&
        !editor.placing &&
        !drawerIsOpen
    const details = {
        editor,
        nameRef,
        deleteTypeRef,
        onEditShape: (type: LegendType) => {
            setShapeType(type)
            openDialog('shape')
        },
        onDeleteLegendType: (type: LegendType) =>
            deleteType(() => editor.removeLegendType(type)),
        onDeleteCustomZone: (type: CustomZoneType) =>
            deleteType(() => editor.removeCustomZone(type)),
        // These buttons go away with the selection
        onCopySelected: () => {
            editor.copy()
            focusAfterSelection()?.focus()
        },
        onCutSelected: () => {
            editor.cut()
            focusAfterSelection()?.focus()
        },
        onApplyRotation: () => keepFocus(editor.applyRotation),
        onDropRotation: () => keepFocus(editor.dropRotation),
        onMergeSelected: () => {
            editor.mergeSelected()
            focusAfterSelection()?.focus()
        },
        onAddNewType: () => {
            editor.addNewType()
            focusAfterSelection()?.focus()
        },
        onDeleteSelected: () => {
            editor.deleteSelected()
            focusAfterSelection()?.focus()
        },
    }
    const picker = {
        editor,
        onAddZone: addZone,
        onResetLegend: () => openDialog('resetLegend'),
        onOpenSavedTypes: (kind: TypesKind) => {
            setSavedKind(kind)
            openDialog('savedTypes')
        },
        onDownloadTypes: (kind: TypesKind) => {
            if (!doc) return
            const { name } = doc
            downloadTypesText({ kind, name, text: typesText(doc, kind) })
        },
        onUploadTypes: pickFile,
        typesNotice,
        onDismissTypesNotice: () => setTypesNotice(null),
    }

    const mapName: MapNameProps = {
        name: doc?.name ?? '',
        onRename: renameMap,
        warningFor: (name) =>
            notSavingWarning(savingStatus({ id: openId, name }, maps ?? [])),
    }

    const toolbar = {
        map: doc,
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        onUndo: () => travel('undo'),
        onRedo: () => travel('redo'),
        editor,
        onNewMap: startNewMap,
        onResize: () => {
            setResizeWasOpened(true)
            openDialog('resize')
        },
        onOpenSaved: () => {
            // So the list has the latest
            saved.flush()
            openDialog('saved')
        },
        onDownload: () => doc && downloadMap(doc),
        onUpload: () => pickFile('map'),
        onExport: () => openDialog('export'),
        onOpenHelp: () => openDialog('help'),
        onOpenSettings: () => openDialog('settings'),
    }
    const phoneTools = (
        <>
            <ToolButtons
                phoneLayout
                editor={editor}
                lockedReason={doc ? undefined : LOCK_REASONS.noMap}
            />
            <ZoomPopover viewport={viewport} hasMap={doc !== null} />
        </>
    )

    usePageKeys(doc !== null && dialog === null, {
        undo: () => travel('undo'),
        redo: () => travel('redo'),
        copy: () => withKeys(editor.copy),
        cut: () => withKeys(editor.cut),
        paste: editor.paste,
        smaller: () => editor.stepEraserSize(-1),
        bigger: () => editor.stepEraserSize(1),
        turnLeft: () => editor.turn(-1),
        turnRight: () => editor.turn(1),
        apply: () => {
            if (editor.rotating) keepFocus(editor.applyRotation)
        },
        cancel: () => {
            // Its buttons go away
            if (editor.rotating) keepFocus(editor.cancel)
            else editor.cancel()
        },
    })

    return (
        <main data-full-window className="flex h-dvh flex-col overflow-hidden">
            <title>Map Maker // IceNine</title>
            <PageHeader isDesktop={isDesktop} isSideways={isSideways} />
            {/* Sideways, it's above the drawer at any height */}
            <div inert={drawerIsTall && !isSideways}>
                {isDesktop ? (
                    <DesktopToolbar {...toolbar} />
                ) : (
                    <PhoneToolbar
                        {...toolbar}
                        tools={isSideways && phoneTools}
                    />
                )}
                {noticeIsOpen && movedAside !== null && (
                    <RejectedMapNotice
                        saved={movedAside}
                        onDismiss={() => {
                            dismissBackup()
                            setNoticeIsOpen(false)
                            focusAfterRender(
                                () => mapRef.current ?? formTitleRef.current,
                            )
                        }}
                    />
                )}
                {showsFailure && (
                    <SaveFailedNotice
                        onDismiss={() => {
                            saved.dismissFailure()
                            focusAfterRender(() => mapRef.current)
                        }}
                    />
                )}
            </div>

            <div
                inert={drawerIsTall}
                className={cn(
                    'grid min-h-0 flex-1',
                    isDesktop
                        ? 'mt-4 grid-cols-[17rem_minmax(0,1fr)_16rem] gap-4 px-6 pb-6 short-desktop:mt-2 short-desktop:pb-3'
                        : ['mt-3', isSideways && 'mt-1.5'],
                )}
            >
                {isDesktop && (
                    <LegendZonesPanel
                        doc={doc}
                        legendRef={legendRef}
                        mapName={mapName}
                        {...picker}
                    />
                )}
                <div
                    className={cn(
                        'relative flex min-h-0 min-w-0',
                        // Ruler numbers stick out past the ends of the map, and must never make it
                        // scroll. The new map form may need to on a small screen
                        doc ? 'overflow-clip' : 'overflow-y-auto',
                        !isDesktop && 'border-y',
                    )}
                >
                    {doc ? (
                        <MapView
                            key={mapNumber}
                            doc={doc}
                            viewport={viewport}
                            mapRef={mapRef}
                            legendRef={legendRef}
                            showRulers={showRulers}
                            showNames={settings.objectNames}
                            swapZoom={settings.swapZoom}
                            editor={editor}
                            coveredBottom={
                                eraserStrip ? ERASER_STRIP_HEIGHT : 0
                            }
                            // Taller, it covers the whole map, so there's nothing to make room for
                            drawerShare={drawerIsShown ? PEEK : 0}
                        />
                    ) : (
                        <EmptyMap
                            titleRef={formTitleRef}
                            onCreate={createMap}
                            onUpload={() => pickFile('map')}
                        />
                    )}
                    {eraserStrip && (
                        <div
                            className="absolute inset-x-0 bottom-0 flex items-center justify-center border-t bg-background/90"
                            style={{ height: ERASER_STRIP_HEIGHT }}
                        >
                            <EraserSizes editor={editor} phoneLayout />
                        </div>
                    )}
                </div>
                {isDesktop && (
                    <SelectedPanel doc={doc} viewport={viewport} {...details} />
                )}
            </div>

            {!isDesktop && (
                <div inert={drawerIsShown}>
                    {!isSideways && (
                        <div className="flex justify-between px-3 py-2">
                            {phoneTools}
                        </div>
                    )}
                    {doc && brush && (
                        <BrushBar
                            kind={doc.grid.kind}
                            brush={brush}
                            editor={editor}
                            isOpen={drawerIsOpen}
                            onOpen={(tab) =>
                                changeDrawer({
                                    isOpen: true,
                                    tab,
                                    height: PEEK,
                                })
                            }
                            barRef={brushBarRef}
                        />
                    )}
                </div>
            )}
            {!isDesktop && doc && brush && (
                <PhoneDrawer
                    open={drawerIsOpen}
                    isAway={isPickingColor}
                    onClose={() => changeDrawer({ isOpen: false })}
                    tab={drawer.tab}
                    onChangeTab={(tab) => changeDrawer({ tab })}
                    height={drawer.height}
                    onChangeHeight={(height) => changeDrawer({ height })}
                    tabRef={drawerTabRef}
                    barRef={brushBarRef}
                    onMapEscape={editor.cancel}
                    mapName={<MapName phoneLayout {...mapName} />}
                >
                    {{
                        legend: (
                            <BrushPicker
                                part="legend"
                                doc={doc}
                                brush={brush}
                                {...picker}
                            />
                        ),
                        zones: (
                            <BrushPicker
                                part="zones"
                                doc={doc}
                                brush={brush}
                                {...picker}
                            />
                        ),
                        selected: (
                            <div className="px-4">
                                <SelectedDetails
                                    doc={doc}
                                    phoneLayout
                                    {...details}
                                />
                            </div>
                        ),
                    }}
                </PhoneDrawer>
            )}

            <input
                ref={filePickerRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFile}
                hidden
            />
            <NewMapDialog
                {...dialogProps}
                open={dialog === 'newMap'}
                onCreate={createMap}
            />
            {doc && resizeWasOpened && (
                <Suspense>
                    <ResizeDialog
                        {...dialogProps}
                        open={dialog === 'resize'}
                        doc={doc}
                        objects={editor.objects}
                        areas={editor.areas}
                        onResize={(change) => {
                            editor.resize(change)
                            setDialog(null)
                        }}
                    />
                </Suspense>
            )}
            {doc && (
                <ExportDialog
                    {...dialogProps}
                    open={dialog === 'export'}
                    doc={doc}
                    onRename={renameMap}
                />
            )}
            {doc && shapeType && (
                <ShapeDialog
                    {...dialogProps}
                    open={dialog === 'shape'}
                    kind={doc.grid.kind}
                    start={editableShape(doc.grid.kind, shapeType)}
                    color={shapeType.color}
                    onUse={(shape) => {
                        const isSame =
                            shapeType.footprint === 'custom' &&
                            sameShape(
                                shape,
                                editableShape(doc.grid.kind, shapeType),
                            )
                        // It was drawn at the angle it's at now, so that's its new 0°
                        if (!isSame)
                            editor.editLegendType(shapeType, {
                                footprint: 'custom',
                                shape,
                                rotation: undefined,
                            })
                        setDialog(null)
                    }}
                />
            )}
            <SavedMapsDialog
                {...dialogProps}
                open={dialog === 'saved'}
                maps={maps}
                isUnreadable={isUnreadable}
                saved={saved}
                openMap={
                    doc &&
                    status && {
                        id: openId,
                        doc,
                        status:
                            status.kind === 'saving' && hasFailed
                                ? { kind: 'failed' }
                                : status,
                    }
                }
                onOpen={(entry) => void openSaved(entry)}
            />
            {doc && (
                <SavedSetsDialog
                    {...dialogProps}
                    open={dialog === 'savedTypes'}
                    kind={savedKind}
                    doc={doc}
                    onAdd={(set) => addSet(doc, set)}
                />
            )}
            <MapHelp {...dialogProps} open={dialog === 'help'} />
            {doc && leaving && (
                <LeaveDialog
                    {...dialogProps}
                    open={dialog === 'leave'}
                    openMap={{ id: openId, name: doc.name }}
                    maps={maps ?? []}
                    reason={leaving.reason}
                    onDiscard={() => goTo(leaving.next)}
                    onSave={(name) => saveAndLeave(doc, name, leaving.next)}
                />
            )}
            <ResetLegendDialog
                {...dialogProps}
                open={dialog === 'resetLegend'}
                onReset={() => {
                    editor.resetLegend()
                    setTypesNotice(null)
                }}
            />
            <LoadErrorDialog
                {...dialogProps}
                open={dialog === 'loadError'}
                message={loadError}
            />
            <SettingsDialog
                {...dialogProps}
                open={dialog === 'settings'}
                rulers={showRulers}
                objectNames={settings.objectNames}
                swapZoom={settings.swapZoom}
                onChangeRulers={(rulers) => changeSettings({ rulers })}
                onChangeObjectNames={(objectNames) =>
                    changeSettings({ objectNames })
                }
                merging={settings.merging}
                onChangeSwapZoom={(swapZoom) => changeSettings({ swapZoom })}
                onChangeMerging={(merging) => changeSettings({ merging })}
            />
        </main>
    )
}

type PageHeaderProps = { isDesktop: boolean; isSideways: boolean }

function PageHeader({ isDesktop, isSideways }: PageHeaderProps) {
    return (
        <div
            className={cn(
                'relative px-6',
                isDesktop ? '-mt-4 mb-4' : '-mt-6 mb-3',
                isSideways && 'mt-0 mb-1.5',
            )}
        >
            {/* The phone layout has no room for the title, so there it's only for screen readers */}
            <div className={isDesktop ? 'absolute bottom-0 left-6' : 'sr-only'}>
                <Eyebrow>Lancer</Eyebrow>
                {/* tabIndex -1 and no outline: PageStart focuses this heading after moving here */}
                <h1
                    tabIndex={-1}
                    className="font-heading text-2xl font-semibold tracking-widest uppercase outline-none"
                >
                    Map Maker
                </h1>
            </div>
            {!isSideways && <CategoryBar floating scrollCards />}
            {/* The phone layout has this in its menu instead */}
            {isDesktop && <ModeToggle className="absolute top-8 right-6" />}
        </div>
    )
}

type EmptyMapProps = {
    titleRef: RefObject<HTMLElement | null>
    onCreate: (size: GridSize) => void
    onUpload: () => void
}

/** Where the map goes, before there is one */
function EmptyMap({ titleRef, onCreate, onUpload }: EmptyMapProps) {
    return (
        <Card
            size="sm"
            className={cn(
                flatCardClass,
                glideClass,
                'm-auto w-full max-w-sm shrink-0',
            )}
        >
            <CardContent className="flex flex-col gap-5">
                <SectionTitle
                    focusRef={(node) => {
                        titleRef.current = node
                    }}
                >
                    New map
                </SectionTitle>
                <NewMapForm onCreate={onCreate} />
                <Button
                    type="button"
                    variant="outline"
                    onClick={onUpload}
                    className={glideClass}
                >
                    <IconUpload data-icon="inline-start" />
                    Upload a map
                </Button>
            </CardContent>
        </Card>
    )
}
