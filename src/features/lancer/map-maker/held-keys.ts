/**
 * Keeps track of whether a real Ctrl key is down, which is how a trackpad pinch is told apart from
 * Ctrl + wheel. Letting go of a key while another window has focus is never reported here, so
 * leaving the window counts as letting go
 */
export function trackCtrlKey(): { isHeld: () => boolean; stop: () => void } {
    let held = false
    const down = (event: KeyboardEvent): void => {
        if (event.key === 'Control') held = true
    }
    const up = (event: KeyboardEvent): void => {
        if (event.key === 'Control') held = false
    }
    const release = (): void => {
        held = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    return {
        isHeld: () => held,
        stop: () => {
            window.removeEventListener('keydown', down)
            window.removeEventListener('keyup', up)
            window.removeEventListener('blur', release)
        },
    }
}
