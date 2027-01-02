import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconCopy, IconDownload, IconTrash } from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { neighborAfterRemoval } from '@/lib/focus'
import { ConfirmDialog } from './confirm-dialog'
import { LOCK_REASONS } from './lock-reasons'
import type { MapDialogProps } from './map-dialogs'
import { downloadMap, downloadMapText } from './map-file'
import { MapPicture } from './map-picture'
import type { MapDoc } from './map-state'
import { mapSizeLabel } from './map-text'
import { parseMap } from './saved-map'
import {
    findNamed,
    MAX_SAVED,
    newestFirst,
    type SavedMapEntry,
} from './saved-maps'
import { readMapText } from './saved-maps-storage'
import type { SavedMaps, SaveResult } from './saved-maps-store'
import {
    cannotListText,
    notSavingLine,
    refusedText,
    savedWhen,
    STORAGE_REFUSED,
} from './saved-text'
import { IconButton } from './toolbar-parts'

type SavedMapsProps = {
    /** Null while they're loading, or if they can't be */
    maps: readonly SavedMapEntry[] | null
    isUnreadable: boolean
    saved: SavedMaps
    /** The open map, if there is one, and how saving it is going */
    openMap: { id: string; doc: MapDoc; status: SaveResult } | null
    onOpen: (entry: SavedMapEntry) => void
}

/** The maps saved in this browser */
export function SavedMapsDialog({
    open,
    onClose,
    onCloseAutoFocus,
    ...list
}: MapDialogProps & SavedMapsProps) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    reducedMotionClass,
                    'max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-5 max-sm:p-4 sm:max-w-2xl',
                )}
            >
                {/* As tall as the button to close it, so that stays clear of Save a copy */}
                <DialogHeader className="min-h-8">
                    <DialogTitle>Saved maps</DialogTitle>
                </DialogHeader>
                <SavedMapsList {...list} />
            </DialogContent>
        </Dialog>
    )
}

function SavedMapsList({
    maps,
    isUnreadable,
    saved,
    openMap,
    onOpen,
}: SavedMapsProps) {
    const [now] = useState(() => new Date())
    const [problem, setProblem] = useState<string | null>(null)
    const [deleting, setDeleting] = useState<SavedMapEntry | null>(null)
    // Kept while the question fades out
    const [lastDeleting, setLastDeleting] = useState<SavedMapEntry | null>(null)
    const copyRef = useRef<HTMLButtonElement>(null)
    const deleteButtons = useRef(new Map<string, HTMLButtonElement>())
    const returnFocusTo = useRef<HTMLElement | null | undefined>(null)

    const status = openMap?.status
    const isSaving = status?.kind === 'saving'
    const entries = maps ?? []
    const openEntry = isSaving
        ? entries.find(({ id }) => id === openMap?.id)
        : undefined
    // A renamed map that isn't saving has left its last saved version behind, which is one of these
    const others = newestFirst(entries.filter((entry) => entry !== openEntry))
    const clash =
        status?.kind === 'taken' ? findNamed(others, status.name) : undefined
    const copyLocked = !openMap
        ? LOCK_REASONS.noMap
        : entries.length >= MAX_SAVED
          ? LOCK_REASONS.savedMapsFull
          : null

    /** Runs something the browser may refuse, and says so if it does */
    async function attempt(
        run: () => Promise<void>,
        refused: string,
    ): Promise<void> {
        setProblem(null)
        try {
            await run()
        } catch {
            setProblem(refused)
        }
    }

    function confirmDelete(entry: SavedMapEntry): void {
        const next = neighborAfterRemoval(others, others.indexOf(entry))
        returnFocusTo.current = next
            ? deleteButtons.current.get(next.id)
            : copyRef.current
        void attempt(
            () => saved.delete(entry.id),
            refusedText('delete', entry.name),
        )
    }

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p aria-live="polite">
                    {maps && `${maps.length} of ${MAX_SAVED} saved maps`}
                </p>
                <Hint label={copyLocked}>
                    <Button
                        ref={copyRef}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-disabled={copyLocked !== null}
                        className={cn(copyLocked && lockedButtonClass)}
                        onClick={() => {
                            if (copyLocked || !openMap) return
                            void attempt(
                                () => saved.copy(openMap.doc),
                                STORAGE_REFUSED,
                            )
                        }}
                    >
                        <IconCopy data-icon="inline-start" />
                        Save a copy
                    </Button>
                </Hint>
            </div>
            <div className="flex min-h-24 flex-col gap-3 overflow-y-auto">
                {(problem !== null || isUnreadable) && (
                    <p role="alert" className="text-destructive">
                        {problem ?? cannotListText}
                    </p>
                )}
                {(openMap || others.length > 0) && (
                    <ul className="flex flex-col gap-2">
                        {openMap && (
                            <Row
                                name={openMap.doc.name}
                                picture={<MapPicture map={openMap.doc} />}
                                line={[
                                    mapSizeLabel(openMap.doc.grid),
                                    openEntry &&
                                        savedWhen(openEntry.savedAt, now, {
                                            hasTime: true,
                                        }),
                                ]}
                                warning={notSavingLine(openMap.status)}
                                isOpen
                            >
                                <IconButton
                                    label={`Download "${openMap.doc.name}"`}
                                    icon={IconDownload}
                                    onClick={() => downloadMap(openMap.doc)}
                                />
                            </Row>
                        )}
                        {others.map((entry) => (
                            <Row
                                key={entry.id}
                                name={entry.name}
                                picture={
                                    <StoredPicture
                                        // Draws it again once it's saved again
                                        key={entry.savedAt}
                                        id={entry.id}
                                    />
                                }
                                line={[
                                    mapSizeLabel(entry.grid),
                                    savedWhen(entry.savedAt, now, {
                                        hasTime: true,
                                    }),
                                ]}
                                isClash={entry === clash}
                            >
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    aria-label={`Open "${entry.name}"`}
                                    onClick={() => onOpen(entry)}
                                >
                                    Open
                                </Button>
                                <IconButton
                                    label={`Download "${entry.name}"`}
                                    icon={IconDownload}
                                    onClick={() =>
                                        void attempt(
                                            () => downloadSaved(entry),
                                            refusedText('open', entry.name),
                                        )
                                    }
                                />
                                <IconButton
                                    ref={(node) => {
                                        if (node)
                                            deleteButtons.current.set(
                                                entry.id,
                                                node,
                                            )
                                        else
                                            deleteButtons.current.delete(
                                                entry.id,
                                            )
                                    }}
                                    label={`Delete "${entry.name}"`}
                                    icon={IconTrash}
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => {
                                        returnFocusTo.current =
                                            deleteButtons.current.get(entry.id)
                                        setDeleting(entry)
                                        setLastDeleting(entry)
                                    }}
                                />
                            </Row>
                        ))}
                    </ul>
                )}
                {maps?.length === 0 && (
                    <p className="text-muted-foreground">
                        No saved maps yet. Give a map a name and it saves here
                        automatically.
                    </p>
                )}
            </div>
            <p className="text-xs text-muted-foreground">
                Saved in this browser only. Clearing your browsing data deletes
                them, so download a copy of anything you want to keep.
            </p>
            <ConfirmDialog
                open={deleting !== null}
                title={`Delete "${lastDeleting?.name}"?`}
                description="This can't be undone."
                action="Delete"
                onConfirm={() => deleting && confirmDelete(deleting)}
                onClose={() => setDeleting(null)}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    returnFocusTo.current?.focus()
                }}
            />
        </>
    )
}

async function downloadSaved(entry: SavedMapEntry): Promise<void> {
    const text = await readMapText(entry.id)
    if (text === null) throw new Error('It’s gone')
    downloadMapText(text, entry)
}

type RowProps = {
    name: string
    picture: ReactNode
    /** Joined with commas */
    line: (string | undefined)[]
    warning?: string | null
    /** The open map has the same name */
    isClash?: boolean
    isOpen?: boolean
    children: ReactNode
}

function Row({
    name,
    picture,
    line,
    warning = null,
    isClash,
    isOpen,
    children,
}: RowProps) {
    return (
        <li
            className={cn(
                'flex items-center gap-3 border p-2 max-sm:flex-wrap',
                isOpen && 'border-primary',
                (warning !== null || isClash) && 'border-destructive',
            )}
        >
            <div className="flex size-14 shrink-0">{picture}</div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 max-sm:min-w-40">
                <div className="flex flex-wrap items-center gap-x-2">
                    <p className="font-semibold wrap-anywhere">{name}</p>
                    {isOpen && (
                        <span className="border border-primary px-1.5 font-heading text-xs tracking-widest text-primary uppercase">
                            Open now
                        </span>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">
                    {line.filter(Boolean).join(', ')}
                </p>
                {warning !== null && (
                    <p className="text-xs wrap-anywhere text-destructive">
                        {warning}
                    </p>
                )}
            </div>
            <div className="ml-auto flex shrink-0 gap-1.5">{children}</div>
        </li>
    )
}

/**
 * Drawn from the saved map each time. Only once it's scrolled into view, since 50 large maps take the
 * browser a few seconds. One that can't be read leaves its place empty
 */
function StoredPicture({ id }: { id: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const [isSeen, setIsSeen] = useState(false)
    const [map, setMap] = useState<MapDoc | null>(null)

    useEffect(() => {
        const element = ref.current
        if (!element) return
        const observer = new IntersectionObserver((changes) => {
            if (!changes.some(({ isIntersecting }) => isIntersecting)) return
            setIsSeen(true)
            observer.disconnect()
        })
        observer.observe(element)
        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        if (!isSeen) return
        let isGone = false
        void readMapText(id)
            .catch(() => null)
            .then((text) => {
                if (!isGone && text !== null) setMap(parseMap(text).doc ?? null)
            })
        return () => {
            isGone = true
        }
    }, [id, isSeen])

    return (
        <div ref={ref} className="size-full">
            {map && <MapPicture map={map} />}
        </div>
    )
}
