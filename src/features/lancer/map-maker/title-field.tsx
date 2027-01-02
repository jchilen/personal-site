import { useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { IconPencil } from '@tabler/icons-react'
import { Hint } from '@/components/hint'
import { Button } from '@/components/ui/button'
import { MAX_NAME_LENGTH } from './legend'
import { cleanName } from './names'
import { notALogin } from './not-a-login'
import { useFieldDraft } from './use-field-draft'

type TitleFieldProps = {
    /** For screen readers */
    label?: string
    describedBy?: string
    maxLength?: number
    /** Empty while it goes by its automatic name */
    name: string
    /** What it's called without a name. Left out if it has to have one */
    autoName?: string
    /**
     * Sent an empty name to go back to the automatic one. `run` goes up each time, so every saved name
     * is its own undo step
     */
    onRename: (name: string, run: number) => void
    /** Sent what would be saved after each keystroke, and null once it's no longer being edited */
    onType?: (name: string | null) => void
    inputRef?: RefObject<HTMLTextAreaElement | null>
}

/**
 * A name as the panel's title, edited in place. It's a one-line textarea because an input never wraps,
 * so a long name would be cut off
 */
export function TitleField({
    label = 'Name',
    describedBy,
    maxLength = MAX_NAME_LENGTH,
    name,
    autoName,
    onRename,
    onType,
    inputRef,
}: TitleFieldProps) {
    const ownRef = useRef<HTMLTextAreaElement>(null)
    const ref = inputRef ?? ownRef
    // What's typed so far. Null when it isn't being edited
    const [draft, setDraft] = useState<string | null>(null)
    const [run, setRun] = useState(0)
    const shown = name || autoName

    const cleaned = (text: string): string => cleanName(text, maxLength).trim()

    function edit(next: string | null): void {
        setDraft(next)
        onType?.(next === null ? null : cleaned(next))
    }

    useFieldDraft(ref, draft !== null, () => {
        // Without a draft, leaving the field saves nothing
        flushSync(() => edit(null))
        ref.current?.blur()
    })

    function save(): void {
        if (draft === null) return
        edit(null)
        const typed = cleaned(draft)
        const next = typed === autoName ? '' : typed
        if (next === name || (next === '' && autoName === undefined)) return
        onRename(next, run)
        setRun(run + 1)
    }

    return (
        <div className="flex items-center">
            <textarea
                ref={ref}
                aria-label={label}
                aria-describedby={describedBy}
                value={draft ?? name}
                placeholder={shown}
                maxLength={maxLength}
                rows={1}
                {...notALogin}
                onFocus={(event) => {
                    edit(name)
                    // Ready to type over
                    event.currentTarget.select()
                }}
                onChange={(event) =>
                    edit(event.target.value.replace(/\s*[\r\n]+\s*/g, ' '))
                }
                onBlur={save}
                onKeyDown={(event) => {
                    // While picking a character from a list, Enter only finishes that
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing)
                        return
                    event.preventDefault()
                    event.currentTarget.blur()
                }}
                className="field-sizing-content max-w-full min-w-0 resize-none border-b border-transparent bg-transparent font-heading leading-tight font-semibold wrap-anywhere outline-none placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:border-cat-tools"
            />
            <Hint label={`Rename ${shown}`}>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Rename ${shown}`}
                    onClick={() => ref.current?.focus()}
                    className="-my-1 shrink-0"
                >
                    <IconPencil className="size-4" />
                </Button>
            </Hint>
        </div>
    )
}
