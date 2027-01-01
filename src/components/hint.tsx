import {
    useRef,
    useState,
    type ComponentProps,
    type PointerEvent,
    type ReactElement,
    type ReactNode,
} from 'react'
import { Slot } from 'radix-ui'
import { cn } from 'cn'
import { hintClass, hintCollisionPadding } from '@/components/hint-styles'
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip'

type PassThroughProps = ComponentProps<typeof Slot.Root> & {
    'data-state'?: string
}

// Hands the tooltip trigger's props on to the control, except data-state. Radix toggles and
// collapsible triggers style themselves by their own data-state (on, open), and the tooltip's
// (closed, delayed-open) would replace it.
//
// The tooltip also only hears about focus from the keyboard. Radix opens it whenever its control gets
// focus, unless a press on that same control caused it. But focus also arrives from code: a popover
// handing it back after a mouse click inside, or focus moving to the next card after one is removed.
// A tooltip popping up then, with the mouse somewhere else, looks like a glitch. :focus-visible is the
// browser's own call on whether focus came from the keyboard. Calling preventDefault instead would
// also stop a toggle group around the control from noticing the focus
function WithoutTooltipState({ onFocus, ...props }: PassThroughProps) {
    const rest = { ...props }
    delete rest['data-state']
    return (
        <Slot.Root
            {...rest}
            onFocus={(event) => {
                if (event.currentTarget.matches(':focus-visible')) {
                    onFocus?.(event)
                }
            }}
        />
    )
}

// Closes the tooltip that's open now, if there is one
const openHint: { setOpen: ((open: boolean) => void) | null } = {
    setOpen: null,
}

type HintProps = {
    // The tooltip's text. For an icon-only button, use the same words as its aria-label. null means
    // no tooltip for now, like a reason that only applies while a control is locked
    label: string | null
    // Why the control is locked right now, shown in parentheses on its own line below the label,
    // so a long tooltip breaks between the two rather than partway through the label
    reason?: string
    // Shown after the label, such as the keys that do the same
    after?: ReactNode
    side?: 'top' | 'right' | 'bottom' | 'left'
    // One focusable control that passes its props through and forwards its ref, like Button
    children: ReactElement
}

/**
 * A tooltip for one control, shown on hover and on keyboard focus. Tooltips only add to what's on
 * the page: touch screens never show them, so anything a person needs must be available another way.
 * The mouse goes right through them, to whatever they cover (see index.css)
 */
export function Hint({
    label,
    reason,
    after,
    side = 'top',
    children,
}: HintProps) {
    // Controlled, so a label coming and going never changes the elements rendered. A different
    // tree would remount the control, and a focused control would lose focus
    const [open, setOpen] = useState(false)
    const controlRef = useRef<HTMLButtonElement>(null)
    // Set by a click, which hides the tooltip until the mouse leaves, or focus moves away and back.
    // Otherwise a click that changes the label, like one that locks the control, would bring it back
    const isDismissed = useRef(false)
    // Hidden by a click, it goes without fading. Until it's gone it's still the top layer to Radix, so
    // it would take an Escape meant for the dialog it's in
    const [skipsFade, setSkipsFade] = useState(false)
    const isShown = open && label !== null

    function dismiss(): void {
        isDismissed.current = true
        // One that's already fading has to finish, or Radix never takes it off the page
        if (isShown) setSkipsFade(true)
        setOpen(false)
        if (openHint.setOpen === setOpen) openHint.setOpen = null
    }

    function allowAgain(): void {
        isDismissed.current = false
    }

    function changeOpen(next: boolean): void {
        if (next && isDismissed.current) return
        // Radix closes a tooltip when its control scrolls. But moving focus to a control can be what
        // scrolls it into view, so a focused one keeps its tooltip. Radix doesn't say why it's closing,
        // and window.event is the only way to tell
        const isScrolling = window.event?.type === 'scroll'
        if (
            !next &&
            isScrolling &&
            controlRef.current?.matches(':focus-visible')
        )
            return
        setOpen(next)
        if (next) {
            setSkipsFade(false)
            openHint.setOpen = setOpen
        } else if (openHint.setOpen === setOpen) openHint.setOpen = null
    }

    // When the mouse leaves a control, Radix keeps its tooltip open for as long as the mouse might be
    // on its way into it, and no other tooltip can open. A control close by, like the next row's
    // button, can be on that path, so reaching one settles it: the open tooltip hands over to this one
    function takeOver({ pointerType }: PointerEvent): void {
        // It was somewhere else, even if a key press is what hid the tooltip
        allowAgain()
        const closeOther = openHint.setOpen
        if (pointerType === 'touch' || !closeOther || closeOther === setOpen) {
            return
        }
        closeOther(false)
        changeOpen(true)
    }

    return (
        <Tooltip open={isShown} onOpenChange={changeOpen}>
            <TooltipTrigger
                ref={controlRef}
                asChild
                onPointerEnter={takeOver}
                onPointerDown={dismiss}
                onClick={dismiss}
                onPointerLeave={allowAgain}
                onBlur={allowAgain}
            >
                <WithoutTooltipState>{children}</WithoutTooltipState>
            </TooltipTrigger>
            {label !== null && (
                <TooltipContent
                    side={side}
                    sideOffset={6}
                    collisionPadding={hintCollisionPadding}
                    // Scrolled out of sight, the control takes its tooltip along
                    hideWhenDetached
                    className={cn(hintClass, skipsFade && 'animate-none!')}
                >
                    {/* One wrapper, since the tooltip is a flex row and would put the reason beside
                        the label. The space stays in the text, so screen readers don't run the two
                        together, but it's dropped where the line breaks */}
                    <span>
                        {label}
                        {after !== undefined && <> {after}</>}
                        {reason !== undefined && (
                            <>
                                {' '}
                                <span className="block">({reason})</span>
                            </>
                        )}
                    </span>
                </TooltipContent>
            )}
        </Tooltip>
    )
}
