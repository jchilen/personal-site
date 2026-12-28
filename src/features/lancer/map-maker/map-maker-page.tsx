import { useRef, useState, type ChangeEvent, type RefObject } from 'react'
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
import { LOCK_REASONS } from './lock-reasons'
import {
    DiscardDialog,
    LoadErrorDialog,
    NewMapDialog,
    ResetLegendDialog,
    SettingsDialog,
} from './map-dialogs'
import { downloadMap, readMapFile } from './map-file'
import { BrushBar, LegendZonesPanel } from './map-panels'
import { hasContent, type GridSize, type MapDoc } from './map-state'
import { DesktopToolbar, PhoneToolbar } from './map-toolbar'
import { MapView } from './map-view'
import { NewMapForm } from './new-map-form'
import type { MapSettings } from './page-settings'
import { loadMapSettings, storeMapSettings } from './page-settings-storage'
import { DESKTOP_QUERY } from './screen-sizes'
import { SelectedPanel } from './selected-panel'
import { EraserSizes, ToolButtons } from './toolbar-parts'
import { useMapEditor } from './use-map-editor'
import { useMapState } from './use-map-state'
import { usePageKeys } from './use-page-keys'
import { ZoomPopover } from './view-controls'
import { Viewport } from './viewport-store'

const ERASER_STRIP_HEIGHT = 56

type OpenDialog =
    'newMap' | 'discard' | 'loadError' | 'settings' | 'resetLegend'

export function MapMakerPage() {
    const { state, dispatch } = useMapState()
    const { doc, history } = state
    const editor = useMapEditor(state, dispatch)
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const [settings, setSettings] = useState(loadMapSettings)
    const showRulers = settings.rulers ?? isDesktop
    const [viewport] = useState(() => new Viewport())
    // Counts the maps opened, so each one starts fitted, with no ruler numbers highlighted
    const [mapNumber, setMapNumber] = useState(0)

    const [dialog, setDialog] = useState<OpenDialog | null>(null)
    // A loaded map waiting for the discard warning. Without one, the warning leads to a new map
    const [loadedMap, setLoadedMap] = useState<MapDoc | null>(null)

    const filePickerRef = useRef<HTMLInputElement>(null)
    const mapRef = useRef<HTMLDivElement>(null)
    const formTitleRef = useRef<HTMLElement>(null)
    const nameRef = useRef<HTMLInputElement>(null)
    const deleteTypeRef = useRef<HTMLButtonElement>(null)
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
        setLoadedMap(null)
        openDialog(hasContent(doc) ? 'discard' : 'newMap')
    }

    function createMap(grid: GridSize): void {
        dispatch({ type: 'newMap', grid })
        finishAtMap()
    }

    function loadMap(next: MapDoc): void {
        dispatch({ type: 'loadMap', doc: next })
        editor.pickBrush(null)
        finishAtMap()
    }

    function continueAfterDiscard(): void {
        if (loadedMap) loadMap(loadedMap)
        else setDialog('newMap')
    }

    async function handleFile(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        const next = await readMapFile(file)
        // Cleared, so picking the same file again still counts as a change
        input.value = ''
        if (!next) return openDialog('loadError')
        if (!doc || !hasContent(doc)) return loadMap(next)
        setLoadedMap(next)
        openDialog('discard')
    }

    function changeSettings(changes: Partial<MapSettings>): void {
        const next = { ...settings, ...changes }
        setSettings(next)
        storeMapSettings(next)
    }

    function addZone(): void {
        editor.addCustomZone()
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
                ),
        )
    }

    const pickFile = (): void => filePickerRef.current?.click()
    const Toolbar = isDesktop ? DesktopToolbar : PhoneToolbar
    const { brush } = editor
    const eraserStrip =
        !isDesktop && doc && editor.tool === 'erase' && !editor.placing

    usePageKeys(doc !== null && dialog === null, {
        undo: editor.undo,
        redo: editor.redo,
        smaller: () => editor.stepEraserSize(-1),
        bigger: () => editor.stepEraserSize(1),
        cancel: editor.cancel,
    })

    return (
        <main data-full-window className="flex h-dvh flex-col overflow-hidden">
            <title>Map Maker // IceNine</title>
            <PageHeader isDesktop={isDesktop} />
            <Toolbar
                size={doc?.grid ?? null}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
                onUndo={editor.undo}
                onRedo={editor.redo}
                editor={editor}
                onNewMap={startNewMap}
                onLoad={pickFile}
                onSave={() => doc && downloadMap(doc)}
                onOpenSettings={() => openDialog('settings')}
            />

            <div
                className={cn(
                    'grid min-h-0 flex-1',
                    isDesktop
                        ? 'mt-4 grid-cols-[17rem_minmax(0,1fr)_16rem] gap-4 px-6 pb-6 short-desktop:mt-2 short-desktop:pb-3'
                        : 'mt-3',
                )}
            >
                {isDesktop && (
                    <LegendZonesPanel
                        doc={doc}
                        editor={editor}
                        onAddZone={addZone}
                        onResetLegend={() => openDialog('resetLegend')}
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
                            showRulers={showRulers}
                            swapZoom={settings.swapZoom}
                            editor={editor}
                            coveredBottom={
                                eraserStrip ? ERASER_STRIP_HEIGHT : 0
                            }
                        />
                    ) : (
                        <EmptyMap
                            titleRef={formTitleRef}
                            onCreate={createMap}
                            onLoad={pickFile}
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
                    <SelectedPanel
                        doc={doc}
                        viewport={viewport}
                        editor={editor}
                        nameRef={nameRef}
                        deleteTypeRef={deleteTypeRef}
                        onDeleteLegendType={(type) =>
                            deleteType(() => editor.removeLegendType(type))
                        }
                        onDeleteCustomZone={(type) =>
                            deleteType(() => editor.removeCustomZone(type))
                        }
                        onDeleteSelected={() => {
                            editor.deleteSelected()
                            // The button is about to go away
                            mapRef.current?.focus()
                        }}
                    />
                )}
            </div>

            {!isDesktop && (
                <div className="flex justify-between px-3 py-2">
                    <ToolButtons
                        phoneLayout
                        editor={editor}
                        lockedReason={doc ? undefined : LOCK_REASONS.noMap}
                    />
                    <ZoomPopover viewport={viewport} hasMap={doc !== null} />
                </div>
            )}
            {!isDesktop && brush && <BrushBar brush={brush} />}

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
            <DiscardDialog
                {...dialogProps}
                open={dialog === 'discard'}
                onSaveFirst={() => {
                    if (doc) downloadMap(doc)
                    continueAfterDiscard()
                }}
                onDiscard={continueAfterDiscard}
            />
            <ResetLegendDialog
                {...dialogProps}
                open={dialog === 'resetLegend'}
                onReset={editor.resetLegend}
            />
            <LoadErrorDialog {...dialogProps} open={dialog === 'loadError'} />
            <SettingsDialog
                {...dialogProps}
                open={dialog === 'settings'}
                rulers={showRulers}
                swapZoom={settings.swapZoom}
                onChangeRulers={(rulers) => changeSettings({ rulers })}
                onChangeSwapZoom={(swapZoom) => changeSettings({ swapZoom })}
            />
        </main>
    )
}

function PageHeader({ isDesktop }: { isDesktop: boolean }) {
    return (
        <div
            className={cn(
                'relative px-6',
                isDesktop ? '-mt-4 mb-4' : '-mt-6 mb-3',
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
            <CategoryBar floating scrollCards />
            {/* The phone layout has this in its menu instead */}
            {isDesktop && <ModeToggle className="absolute top-8 right-6" />}
        </div>
    )
}

type EmptyMapProps = {
    titleRef: RefObject<HTMLElement | null>
    onCreate: (size: GridSize) => void
    onLoad: () => void
}

/** Where the map goes, before there is one */
function EmptyMap({ titleRef, onCreate, onLoad }: EmptyMapProps) {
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
                    onClick={onLoad}
                    className={glideClass}
                >
                    <IconUpload data-icon="inline-start" />
                    Load a saved map
                </Button>
            </CardContent>
        </Card>
    )
}
