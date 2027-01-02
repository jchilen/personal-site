import { useId, useRef, useState, type RefObject } from 'react'
import { cn } from 'cn'
import {
    lockedButtonClass,
    underlineInputClass,
} from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { eyebrowClass } from '@/components/text-styles'
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LOCK_REASONS } from './lock-reasons'
import type { MapDialogProps } from './map-dialogs'
import { MAX_MAP_NAME_LENGTH } from './map-state'
import { cleanName } from './names'
import { notALogin } from './not-a-login'
import { hasRoom, savingStatus, type SavedMapEntry } from './saved-maps'
import type { SaveResult } from './saved-maps-store'
import { leaveText, notSavingWarning, STORAGE_REFUSED } from './saved-text'

type LeaveProps = {
    openMap: { id: string; name: string }
    maps: readonly SavedMapEntry[]
    /** Why the open map isn't saved */
    reason: SaveResult
    onDiscard: () => void
    /** Saves the map under this name and goes on. If that didn't work, it stays */
    onSave: (name: string) => Promise<SaveResult>
}

/** Asks before replacing a map that isn't among the saved ones */
export function LeaveDialog({
    open,
    onClose,
    onCloseAutoFocus,
    ...form
}: MapDialogProps & LeaveProps) {
    const nameRef = useRef<HTMLInputElement>(null)
    return (
        <AlertDialog open={open} onOpenChange={onClose}>
            <AlertDialogContent
                onOpenAutoFocus={(event) => {
                    // Without the field, it goes to Stay
                    if (!nameRef.current) return
                    event.preventDefault()
                    nameRef.current.focus()
                    nameRef.current.select()
                }}
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    reducedMotionClass,
                    'data-[size=default]:sm:max-w-lg',
                )}
            >
                <LeaveForm nameRef={nameRef} {...form} />
            </AlertDialogContent>
        </AlertDialog>
    )
}

function LeaveForm({
    nameRef,
    openMap: { id, name },
    maps,
    reason,
    onDiscard,
    onSave,
}: LeaveProps & { nameRef: RefObject<HTMLInputElement | null> }) {
    const fieldId = useId()
    const warningId = useId()
    const [typed, setTyped] = useState(name)
    // The text above already says what's wrong with the name it opens with
    const [isTouched, setIsTouched] = useState(false)
    const [hasFailed, setHasFailed] = useState(false)

    const nextName = cleanName(typed, MAX_MAP_NAME_LENGTH).trim()
    const status = savingStatus({ id, name: nextName }, maps)
    const canSave = hasRoom(id, maps)
    const lockedReason = !canSave
        ? LOCK_REASONS.savedMapsFull
        : nextName === '' || status.kind === 'untitled'
          ? LOCK_REASONS.noName
          : status.kind === 'taken'
            ? LOCK_REASONS.nameTaken
            : null
    const { title, text } = leaveText(name, reason, canSave)
    const warning = hasFailed
        ? STORAGE_REFUSED
        : isTouched
          ? notSavingWarning(status)
          : null

    async function save(): Promise<void> {
        if (lockedReason) return
        setHasFailed(false)
        const result = await onSave(nextName)
        setIsTouched(true)
        setHasFailed(result.kind === 'failed')
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault()
                void save()
            }}
            className="contents"
        >
            <AlertDialogHeader>
                <AlertDialogTitle className="wrap-anywhere">
                    {title}
                </AlertDialogTitle>
                <AlertDialogDescription className="wrap-anywhere">
                    {text}
                </AlertDialogDescription>
            </AlertDialogHeader>
            {canSave && (
                <div className="flex flex-col gap-1.5">
                    <label htmlFor={fieldId} className={eyebrowClass}>
                        Name
                    </label>
                    <Input
                        ref={nameRef}
                        id={fieldId}
                        value={typed}
                        maxLength={MAX_MAP_NAME_LENGTH}
                        {...notALogin}
                        aria-describedby={
                            warning === null ? undefined : warningId
                        }
                        onChange={(event) => {
                            setTyped(event.target.value)
                            setIsTouched(true)
                            setHasFailed(false)
                        }}
                        className={underlineInputClass}
                    />
                    {warning !== null && (
                        <p
                            id={warningId}
                            role="alert"
                            className="text-sm wrap-anywhere text-destructive"
                        >
                            {warning}
                        </p>
                    )}
                </div>
            )}
            <AlertDialogFooter>
                <AlertDialogCancel type="button">Stay</AlertDialogCancel>
                {/* Plain buttons: AlertDialogAction would close the dialog itself, right after these had
                    opened the next one */}
                <Button type="button" variant="destructive" onClick={onDiscard}>
                    Discard
                </Button>
                <Hint label={lockedReason}>
                    <Button
                        type="submit"
                        // Locked, it's outlined, since the stripes don't show on solid gold
                        variant={lockedReason ? 'outline' : 'default'}
                        aria-disabled={lockedReason !== null}
                        className={cn(lockedReason && lockedButtonClass)}
                    >
                        Save and continue
                    </Button>
                </Hint>
            </AlertDialogFooter>
        </form>
    )
}
