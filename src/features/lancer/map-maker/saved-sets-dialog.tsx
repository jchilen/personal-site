import { useEffect, useId, useRef, useState } from 'react'
import { IconDownload, IconTrash } from '@tabler/icons-react'
import { cn } from 'cn'
import {
    lockedButtonClass,
    underlineInputClass,
} from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { neighborAfterRemoval } from '@/lib/focus'
import { ConfirmDialog } from './confirm-dialog'
import { LOCK_REASONS } from './lock-reasons'
import type { MapDialogProps } from './map-dialogs'
import { downloadTypesText, typesText } from './map-file'
import { MAX_MAP_NAME_LENGTH, type GridKind, type MapDoc } from './map-state'
import { counted, type TypesKind } from './map-text'
import { cleanName } from './names'
import { notALogin } from './not-a-login'
import { solidColor } from './palette'
import type { ObjectType, ZoneType } from './saved-map'
import { findNamed, MAX_SAVED, newestFirst } from './saved-maps'
import {
    deleteSet,
    listSets,
    renameSet,
    saveSet,
    type SavedSet,
} from './saved-sets-storage'
import { refusedText, savedWhen, SETS_TEXT } from './saved-text'
import { TypeSwatch } from './swatches'
import { TitleField } from './title-field'
import { IconButton } from './toolbar-parts'

type SavedSetsProps = {
    kind: TypesKind
    doc: MapDoc
    /** Adds a set's types to the ones in the panel */
    onAdd: (set: SavedSet) => void
}

/** The sets of object types, or of custom zones, saved in this browser */
export function SavedSetsDialog({
    open,
    onClose,
    onCloseAutoFocus,
    ...list
}: MapDialogProps & SavedSetsProps) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    reducedMotionClass,
                    'flex max-h-[calc(100dvh-2rem)] flex-col gap-5 max-sm:p-4 sm:max-w-xl',
                )}
            >
                <DialogHeader className="min-h-8">
                    <DialogTitle>{SETS_TEXT[list.kind].title}</DialogTitle>
                </DialogHeader>
                <SavedSets {...list} />
            </DialogContent>
        </Dialog>
    )
}

/** A question about a set, asked before going ahead */
type Question = {
    title: string
    description?: string
    action: string
    onConfirm: () => void
}

function SavedSets({ kind, doc, onAdd }: SavedSetsProps) {
    const text = SETS_TEXT[kind]
    const fieldId = useId()
    const [now] = useState(() => new Date())
    const [typed, setTyped] = useState('')
    const [problem, setProblem] = useState<string | null>(null)
    const [question, setQuestion] = useState<Question | null>(null)
    const [isAsking, setIsAsking] = useState(false)
    const fieldRef = useRef<HTMLInputElement>(null)
    const deleteButtons = useRef(new Map<string, HTMLButtonElement>())
    const returnFocusTo = useRef<HTMLElement | null | undefined>(null)
    const { sets, hasFailed, reload } = useSets(kind)

    const list = newestFirst(sets ?? [])
    const name = cleanName(typed, MAX_MAP_NAME_LENGTH).trim()
    const types = kind === 'objectTypes' ? doc.legend : doc.customZoneTypes
    const lockedReason =
        types.length === 0
            ? LOCK_REASONS.nothingToSave[kind]
            : list.length >= MAX_SAVED && !findNamed(list, name)
              ? LOCK_REASONS.savedSetsFull
              : name === ''
                ? LOCK_REASONS.noName
                : null

    const message = problem ?? (hasFailed ? text.cannotList : null)

    /** Runs something the browser may refuse, and says so if it does */
    async function attempt(
        run: () => Promise<void>,
        refused: string,
    ): Promise<void> {
        setProblem(null)
        try {
            await run()
            await reload()
        } catch {
            setProblem(refused)
        }
    }

    function ask(next: Question, returnTo: HTMLElement | null | undefined) {
        returnFocusTo.current = returnTo
        setQuestion(next)
        setIsAsking(true)
    }

    function save(canReplace: boolean): void {
        if (lockedReason) return
        void attempt(async () => {
            const set = { name, text: typesText(doc, kind) }
            const result = await saveSet(kind, set, canReplace)
            if (result.kind === 'saved') setTyped('')
            if (result.kind === 'taken')
                ask(
                    {
                        title: `Replace "${result.name}"?`,
                        action: 'Replace',
                        onConfirm: () => save(true),
                    },
                    fieldRef.current,
                )
        }, text.refused)
    }

    function rename(set: SavedSet, next: string): void {
        void attempt(
            async () => {
                const result = await renameSet(kind, set.id, next)
                if (result.kind === 'taken')
                    setProblem(`Another saved set is named "${result.name}".`)
            },
            refusedText('rename', set.name),
        )
    }

    function askToDelete(set: SavedSet): void {
        ask(
            {
                title: `Delete "${set.name}"?`,
                description: "This can't be undone.",
                action: 'Delete',
                onConfirm: () => {
                    const next = neighborAfterRemoval(list, list.indexOf(set))
                    returnFocusTo.current = next
                        ? deleteButtons.current.get(next.id)
                        : fieldRef.current
                    void attempt(
                        () => deleteSet(kind, set.id),
                        refusedText('delete', set.name),
                    )
                },
            },
            deleteButtons.current.get(set.id),
        )
    }

    return (
        <>
            <form
                onSubmit={(event) => {
                    event.preventDefault()
                    save(false)
                }}
                className="flex flex-col gap-1"
            >
                <label htmlFor={fieldId} className="text-muted-foreground">
                    {text.field}
                </label>
                <div className="flex items-end gap-3">
                    <Input
                        ref={fieldRef}
                        id={fieldId}
                        value={typed}
                        maxLength={MAX_MAP_NAME_LENGTH}
                        {...notALogin}
                        onChange={(event) => setTyped(event.target.value)}
                        className={underlineInputClass}
                    />
                    <Hint label={lockedReason}>
                        <Button
                            type="submit"
                            size="sm"
                            // Locked, it's outlined, since the stripes don't show on solid gold
                            variant={lockedReason ? 'outline' : 'default'}
                            aria-disabled={lockedReason !== null}
                            className={cn(lockedReason && lockedButtonClass)}
                        >
                            Save
                        </Button>
                    </Hint>
                </div>
            </form>
            <p aria-live="polite">{sets && `${sets.length} of ${MAX_SAVED}`}</p>
            {(message !== null || list.length > 0) && (
                <div className="flex flex-col gap-3 overflow-y-auto">
                    {message !== null && (
                        <p
                            role="alert"
                            className="wrap-anywhere text-destructive"
                        >
                            {message}
                        </p>
                    )}
                    {list.length > 0 && (
                        <ul className="flex flex-col gap-2">
                            {list.map((set) => (
                                <li
                                    key={set.id}
                                    className="flex items-center gap-3 border p-2 max-sm:flex-wrap"
                                >
                                    {set.kind === 'objectTypes' && (
                                        <TypeIcons
                                            kind={doc.grid.kind}
                                            types={set.types}
                                        />
                                    )}
                                    <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 max-sm:min-w-40">
                                        <TitleField
                                            label={`Name of "${set.name}"`}
                                            name={set.name}
                                            maxLength={MAX_MAP_NAME_LENGTH}
                                            onRename={(next) =>
                                                rename(set, next)
                                            }
                                        />
                                        {set.kind === 'customZones' && (
                                            <ZoneChips types={set.types} />
                                        )}
                                        <p className="text-xs text-muted-foreground">
                                            {counted(
                                                set.types.length,
                                                text.one,
                                            )}
                                            , {savedWhen(set.savedAt, now)}
                                        </p>
                                    </div>
                                    <div className="ml-auto flex shrink-0 gap-1.5">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            aria-label={`Add "${set.name}"`}
                                            onClick={() => onAdd(set)}
                                        >
                                            Add
                                        </Button>
                                        <IconButton
                                            label={`Download "${set.name}"`}
                                            icon={IconDownload}
                                            onClick={() =>
                                                downloadTypesText(set)
                                            }
                                        />
                                        <IconButton
                                            ref={(node) => {
                                                const buttons =
                                                    deleteButtons.current
                                                if (node)
                                                    buttons.set(set.id, node)
                                                else buttons.delete(set.id)
                                            }}
                                            label={`Delete "${set.name}"`}
                                            icon={IconTrash}
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => askToDelete(set)}
                                        />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
            {question && (
                <ConfirmDialog
                    {...question}
                    open={isAsking}
                    onClose={() => setIsAsking(false)}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        returnFocusTo.current?.focus()
                    }}
                />
            )}
        </>
    )
}

function useSets(kind: TypesKind): {
    /** Null until they're loaded, and if they can't be */
    sets: readonly SavedSet[] | null
    hasFailed: boolean
    reload: () => Promise<void>
} {
    const [sets, setSets] = useState<readonly SavedSet[] | null>(null)
    const [hasFailed, setHasFailed] = useState(false)

    useEffect(() => {
        let isGone = false
        listSets(kind).then(
            (loaded) => {
                if (!isGone) setSets(loaded)
            },
            () => {
                if (!isGone) setHasFailed(true)
            },
        )
        return () => {
            isGone = true
        }
    }, [kind])

    return {
        sets,
        hasFailed,
        reload: async () => setSets(await listSets(kind)),
    }
}

// Enough to tell sets apart
const MOST_SHOWN = 4

/** The first few object types in a set */
function TypeIcons({
    kind,
    types,
}: {
    kind: GridKind
    types: readonly ObjectType[]
}) {
    return (
        <div
            aria-hidden="true"
            className="grid size-14 shrink-0 grid-cols-2 place-content-center place-items-center gap-1"
        >
            {types.slice(0, MOST_SHOWN).map((type, i) => (
                <TypeSwatch
                    key={i}
                    kind={kind}
                    type={type}
                    className="size-6"
                />
            ))}
        </div>
    )
}

/** The first few zones in a set */
function ZoneChips({ types }: { types: readonly ZoneType[] }) {
    return (
        <div
            aria-hidden="true"
            className="flex max-w-full flex-wrap gap-1 py-1"
        >
            {types.slice(0, MOST_SHOWN).map(({ name, color }, i) => (
                <span
                    key={i}
                    className="max-w-full truncate border border-l-4 px-1.5 font-heading text-xs leading-5 tracking-wider text-muted-foreground uppercase"
                    style={{ borderLeftColor: solidColor(color) }}
                >
                    {name}
                </span>
            ))}
        </div>
    )
}
