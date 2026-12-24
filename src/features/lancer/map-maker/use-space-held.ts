import { useEffect, useEffectEvent, useRef, useState } from 'react'

/** Space belongs to text fields, and to a control someone reached with the keyboard */
function spaceIsFree(map: HTMLElement | null, usingKeyboard: boolean): boolean {
    const focused = document.activeElement
    if (!focused || focused === document.body || focused === map) return true
    if (focused.matches('input, textarea')) return false
    // After clicking a button, focus stays on it, and Space would press it again. With the pointer
    // over the map, a drag is what's wanted
    return !usingKeyboard
}

/** Whether Space is held with the pointer over the map, which turns a drag into a pan */
export function useSpaceHeld(
    mapRef: React.RefObject<HTMLElement | null>,
): boolean {
    const [held, setHeld] = useState(false)
    const usingKeyboard = useRef(false)

    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        if (event.key === 'Tab') usingKeyboard.current = true
        if (event.key !== ' ') return
        const overMap = mapRef.current?.matches(':hover') ?? false
        if (!held && !overMap) return
        if (!held && !spaceIsFree(mapRef.current, usingKeyboard.current)) return
        event.preventDefault()
        setHeld(true)
    })
    const onKeyUp = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== ' ' || !held) return
        // Buttons are pressed by letting go of Space, so this has to be stopped too
        event.preventDefault()
        setHeld(false)
    })

    useEffect(() => {
        const release = (): void => setHeld(false)
        const usePointer = (): void => {
            usingKeyboard.current = false
        }
        const keyDown = (event: KeyboardEvent): void => onKeyDown(event)
        const keyUp = (event: KeyboardEvent): void => onKeyUp(event)
        window.addEventListener('keydown', keyDown)
        window.addEventListener('keyup', keyUp)
        window.addEventListener('pointerdown', usePointer)
        window.addEventListener('blur', release)
        return () => {
            window.removeEventListener('keydown', keyDown)
            window.removeEventListener('keyup', keyUp)
            window.removeEventListener('pointerdown', usePointer)
            window.removeEventListener('blur', release)
        }
    }, [])

    return held
}
