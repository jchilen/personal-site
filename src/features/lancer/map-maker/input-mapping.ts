// What a wheel turn or key press does to the view. Which wheel does what is in the Map Maker's
// input table; everything here is a plain decision, so it can be tested without a browser.

export type WheelInput = {
    deltaX: number
    deltaY: number
    /** 0 for pixels, 1 for lines, 2 for pages, as in WheelEvent */
    deltaMode: number
    /** 120 per notch. Older than the standard fields, so it may be missing */
    wheelDeltaY?: number
    ctrlKey: boolean
    metaKey: boolean
    altKey: boolean
    shiftKey: boolean
}

export type WheelAction =
    /** Notches turned toward you, which zooms out. Can be part of one, or negative */
    | { type: 'zoom'; notches: number }
    /** Multiply the zoom by `factor` */
    | { type: 'pinch'; factor: number }
    | { type: 'pan'; dx: number; dy: number }

// Firefox can report the wheel in lines or pages
const PIXELS_PER_DELTA = [1, 16, 400]

const DELTA_PER_NOTCH = 100
const WHEEL_DELTA_PER_NOTCH = 120

const PINCH_ZOOM_SPEED = 0.01
// Between the two kinds of turn: even a fast pinch sends less than this at a time, and a mouse sends
// more for each notch, unless it's set to scroll only a line or the browser is zoomed far in
const MOUSE_DELTA = 50

/**
 * How far the wheel turned. The size of a notch depends on the system's scroll settings, so anything
 * that looks like one counts as exactly one. Trackpads and smooth-scrolling wheels send small parts
 * of a notch, which the older wheelDeltaY measures the same way whatever the settings
 */
function notchesTurned({ deltaY, deltaMode, wheelDeltaY }: WheelInput): number {
    const isNotch = deltaMode !== 0 || Math.abs(deltaY) >= DELTA_PER_NOTCH
    if (isNotch) return Math.sign(deltaY)
    return wheelDeltaY
        ? -wheelDeltaY / WHEEL_DELTA_PER_NOTCH
        : deltaY / DELTA_PER_NOTCH
}

/**
 * Browsers report a trackpad pinch as small wheel turns with Ctrl, even though nobody is holding it.
 * Seeing the real key go down rules a pinch out. Not seeing it doesn't prove anything, since a key
 * pressed while another window has focus never reaches the page, so the size has to fit too.
 * wheelDeltaY can't help: Chrome makes it a whole notch for every part of a pinch
 */
export function isTrackpadPinch(
    { ctrlKey, deltaY, deltaMode }: WheelInput,
    ctrlKeyHeld: boolean,
): boolean {
    const isSmall = deltaMode === 0 && Math.abs(deltaY) < MOUSE_DELTA
    return ctrlKey && !ctrlKeyHeld && isSmall
}

export function wheelAction(
    input: WheelInput,
    { ctrlKeyHeld, swapZoom }: { ctrlKeyHeld: boolean; swapZoom: boolean },
): WheelAction {
    const scale = PIXELS_PER_DELTA[input.deltaMode] ?? 1
    const deltaX = input.deltaX * scale
    const deltaY = input.deltaY * scale

    if (isTrackpadPinch(input, ctrlKeyHeld)) {
        return { type: 'pinch', factor: Math.exp(-deltaY * PINCH_ZOOM_SPEED) }
    }
    // macOS already turns Shift + wheel sideways, and other systems leave that to the page
    if (input.shiftKey) return { type: 'pan', dx: -(deltaX || deltaY), dy: 0 }
    // A sideways swipe is never perfectly level, so whichever direction is stronger wins
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
        return { type: 'pan', dx: -deltaX, dy: 0 }
    }
    // Ctrl always zooms, and Cmd does the same on a Mac. Alt does what the plain wheel doesn't
    if (input.ctrlKey || input.metaKey || input.altKey === swapZoom) {
        return {
            type: 'zoom',
            notches: notchesTurned(input),
        }
    }
    return { type: 'pan', dx: 0, dy: -deltaY }
}

/** Macs use Cmd where other systems use Ctrl, and Ctrl + click there is a right-click */
export function isMac(): boolean {
    return /^Mac/.test(navigator.platform)
}

/** A shortcut as it's written in tooltips: "Ctrl + Z", or "Cmd + Z" on a Mac */
export function shortcutLabel(...keys: string[]): string {
    return [isMac() ? 'Cmd' : 'Ctrl', ...keys].join(' + ')
}

type ClickInput = Pick<
    MouseEvent,
    'button' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>

export function isRightClick(
    { button, ctrlKey }: ClickInput,
    onMac: boolean,
): boolean {
    return button === 2 || (onMac && button === 0 && ctrlKey)
}

/** True if a click or drag adds to the selection instead of replacing it */
export function addsToSelection(
    { ctrlKey, metaKey, shiftKey }: ClickInput,
    onMac: boolean,
): boolean {
    return shiftKey || (onMac ? metaKey : ctrlKey)
}

type KeyInput = Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'metaKey' | 'altKey'
> & {
    shiftKey?: boolean
}

export type MapKeyAction =
    | { type: 'zoomIn' }
    | { type: 'zoomOut' }
    | { type: 'fit' }
    | { type: 'moveCursor'; cols: number; rows: number }
    /** Use the current tool at the cursor */
    | { type: 'act' }
    | { type: 'delete' }
    | { type: 'menu' }

const MAP_KEYS = new Map<string, MapKeyAction>([
    ['+', { type: 'zoomIn' }],
    // The same key as + without Shift on many keyboards
    ['=', { type: 'zoomIn' }],
    ['-', { type: 'zoomOut' }],
    ['0', { type: 'fit' }],
    ['Enter', { type: 'act' }],
    ['Delete', { type: 'delete' }],
    ['Backspace', { type: 'delete' }],
    ['ContextMenu', { type: 'menu' }],
    ['ArrowLeft', { type: 'moveCursor', cols: -1, rows: 0 }],
    ['ArrowRight', { type: 'moveCursor', cols: 1, rows: 0 }],
    ['ArrowUp', { type: 'moveCursor', cols: 0, rows: -1 }],
    ['ArrowDown', { type: 'moveCursor', cols: 0, rows: 1 }],
])

/** On a Mac, the key labeled delete is Backspace */
export function isDeleteKey(key: string): boolean {
    return MAP_KEYS.get(key)?.type === 'delete'
}

/** What a key does while the map has focus. Ctrl with + − 0 stays the browser's own zoom */
export function mapKeyAction(input: KeyInput): MapKeyAction | null {
    if (input.ctrlKey || input.metaKey || input.altKey) return null
    // The other way to open a context menu, for keyboards with no menu key
    if (input.key === 'F10' && input.shiftKey) return { type: 'menu' }
    return MAP_KEYS.get(input.key) ?? null
}

export type PageKeyAction =
    | 'undo'
    | 'redo'
    | 'copy'
    | 'cut'
    | 'paste'
    | 'smaller'
    | 'bigger'
    | 'turnLeft'
    | 'turnRight'
    | 'apply'
    | 'cancel'

/** What a key does anywhere on the page, outside text fields and dialogs */
export function pageKeyAction(input: KeyInput): PageKeyAction | null {
    const { ctrlKey, metaKey, altKey, shiftKey } = input
    const key = input.key.toLowerCase()
    if ((ctrlKey || metaKey) && !altKey) {
        if (key === 'z') return shiftKey ? 'redo' : 'undo'
        if (!shiftKey && key === 'c') return 'copy'
        if (!shiftKey && key === 'x') return 'cut'
        if (!shiftKey && key === 'v') return 'paste'
        return key === 'y' && ctrlKey && !shiftKey ? 'redo' : null
    }
    // On keyboards that need AltGr for brackets, Windows reports it as Ctrl and Alt together
    if (metaKey || ctrlKey !== altKey) return null
    if (key === '[') return 'smaller'
    if (key === ']') return 'bigger'
    if (key === 'r' && !ctrlKey) return shiftKey ? 'turnLeft' : 'turnRight'
    if (key === 'enter' && !shiftKey && !altKey) return 'apply'
    return key === 'escape' ? 'cancel' : null
}
