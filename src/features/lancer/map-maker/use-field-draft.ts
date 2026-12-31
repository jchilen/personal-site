import { useEffect, useEffectEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'

/**
 * For a field that saves what's typed when it's left. Stamp and Draw paint as soon as the map is
 * pressed, which is before the press takes focus from the field. So a press anywhere else leaves the
 * field first, and paints with what was typed. Esc drops it
 */
export function useFieldDraft(
    ref: RefObject<HTMLElement | null>,
    isTyping: boolean,
    dropDraft: () => void,
): void {
    const onEscape = useEffectEvent(dropDraft)
    useEffect(() => {
        if (!isTyping) return
        function leave({ target }: PointerEvent): void {
            if (target !== ref.current) flushSync(() => ref.current?.blur())
        }
        // On the window, so it comes before the phone layout's drawer, which would close
        function undo(event: KeyboardEvent): void {
            if (event.key !== 'Escape') return
            event.preventDefault()
            onEscape()
        }
        document.addEventListener('pointerdown', leave, true)
        window.addEventListener('keydown', undo, true)
        return () => {
            document.removeEventListener('pointerdown', leave, true)
            window.removeEventListener('keydown', undo, true)
        }
    }, [ref, isTyping])
}
