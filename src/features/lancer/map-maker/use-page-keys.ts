import { useEffect, useEffectEvent } from 'react'
import { pageKeyAction, type PageKeyAction } from './input-mapping'

// Where these keys already mean something else. The phone layout's drawer is a dialog too, but it stands in
// for the desktop panels, where they work
const HAS_ITS_OWN_KEYS =
    'input, textarea, select, [contenteditable], [role="menu"], [role="dialog"]:not([data-vaul-drawer]), [role="alertdialog"]'

const BROWSER_HAS_TOO: readonly PageKeyAction[] = ['copy', 'cut', 'paste']

function isPressedByEnter(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('button, a, summary, [role="radio"]') !== null
    )
}

const TURNS: readonly PageKeyAction[] = ['turnLeft', 'turnRight']

/** Undo, redo, copy, cut, paste, eraser size, rotating and Esc, wherever focus is on the page */
export function usePageKeys(
    enabled: boolean,
    actions: Record<PageKeyAction, () => void>,
): void {
    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        // A popover that just closed on Esc has already used it
        if (!enabled || event.defaultPrevented) return
        const { target } = event
        if (target instanceof Element && target.closest(HAS_ITS_OWN_KEYS))
            return
        const action = pageKeyAction(event)
        if (!action) return
        if (action === 'apply' && isPressedByEnter(target)) return
        // The browser's own copy still works, for text selected elsewhere on the page
        if (!BROWSER_HAS_TOO.includes(action)) event.preventDefault()
        // Holding the key down would spin it, with an undo step for every turn
        if (event.repeat && TURNS.includes(action)) return
        actions[action]()
    })

    useEffect(() => {
        const keyDown = (event: KeyboardEvent): void => onKeyDown(event)
        window.addEventListener('keydown', keyDown)
        return () => window.removeEventListener('keydown', keyDown)
    }, [])
}
