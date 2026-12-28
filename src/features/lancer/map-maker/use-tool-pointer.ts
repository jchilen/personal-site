import {
    useEffect,
    useRef,
    type MouseEvent,
    type PointerEvent,
    type RefObject,
} from 'react'
import type { LatticePoint, PixelPoint } from '@/lib/grid/types'
import type { MapPointer } from './map-pointer'
import type { MapEditor } from './use-map-editor'

// How long a finger waits before painting, in case a second one is on its way to pan
const TOUCH_START_MS = 100
const TOUCH_START_DISTANCE = 4
const LONG_PRESS_MS = 500
// Fingers are never perfectly still
const TAP_DISTANCE = 10
const RIGHT_CLICK_DISTANCE = 4
const DOUBLE_CLICK_MS = 500
const DOUBLE_CLICK_DISTANCE = { mouse: 6, touch: 24 }

type Click = { at: PixelPoint; time: number }

/** A finger that hasn't done anything yet */
type Touch = {
    pointerId: number
    start: PixelPoint
    /** `ignored` once a second finger has made it a pan, or a long press has opened the menu */
    phase: 'waiting' | 'painting' | 'ignored'
    timer?: ReturnType<typeof setTimeout>
}

type RightPress = {
    start: PixelPoint
    moved: boolean
    released: boolean
    menuRequested: boolean
}

type ToolPointerOptions = {
    mapRef: RefObject<HTMLElement | null>
    pointer: MapPointer
    editor: MapEditor
    /** Space is down, so the left button pans */
    spaceHeld: boolean
    toLattice: (point: PixelPoint) => LatticePoint
    onPress: MapEditor['press']
    onOpenMenu: (at: PixelPoint) => void
}

type ToolPointer = {
    onPointerDown: (event: PointerEvent) => void
    onPointerMove: (event: PointerEvent) => void
    onPointerUp: (event: PointerEvent) => void
    onPointerCancel: (event: PointerEvent) => void
    onPointerLeave: () => void
    onContextMenu: (event: MouseEvent) => void
}

function distance(a: PixelPoint, b: PixelPoint): number {
    return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Uses the current tool with the left mouse button or one finger. Panning is useMapGestures' job */
export function useToolPointer({
    mapRef,
    pointer,
    editor,
    spaceHeld,
    toLattice,
    onPress,
    onOpenMenu,
}: ToolPointerOptions): ToolPointer {
    const fingers = useRef(new Set<number>())
    const touch = useRef<Touch | null>(null)
    const mouseIsDown = useRef(false)
    const rightPress = useRef<RightPress | null>(null)
    const lastClick = useRef<Click | null>(null)

    useEffect(() => () => clearTimeout(touch.current?.timer), [])

    function onMap(event: MouseEvent): PixelPoint {
        const box = mapRef.current?.getBoundingClientRect()
        return {
            x: event.clientX - (box?.left ?? 0),
            y: event.clientY - (box?.top ?? 0),
        }
    }

    function isDoubleClick(at: PixelPoint, by: 'mouse' | 'touch'): boolean {
        const now = performance.now()
        const last = lastClick.current
        const isDouble =
            last !== null &&
            now - last.time <= DOUBLE_CLICK_MS &&
            distance(at, last.at) <= DOUBLE_CLICK_DISTANCE[by]
        // A third click starts over
        lastClick.current = isDouble ? null : { at, time: now }
        return isDouble
    }

    const strokes =
        !editor.placing && (editor.tool === 'draw' || editor.tool === 'erase')
    const selects = !editor.placing && editor.tool === 'select'

    function startTouch(pointerId: number, start: PixelPoint): void {
        const current: Touch = { pointerId, start, phase: 'waiting' }
        touch.current = current
        if (strokes) {
            current.timer = setTimeout(startPainting, TOUCH_START_MS)
        } else if (selects) {
            current.timer = setTimeout(() => {
                current.phase = 'ignored'
                onOpenMenu(start)
            }, LONG_PRESS_MS)
        }
    }

    function startPainting(): void {
        const current = touch.current
        if (current?.phase !== 'waiting') return
        clearTimeout(current.timer)
        current.phase = 'painting'
        onPress(toLattice(current.start))
    }

    /** Drops whatever the finger was about to do */
    function ignoreTouch(): void {
        if (!touch.current) return
        clearTimeout(touch.current.timer)
        touch.current.phase = 'ignored'
        pointer.set(null)
    }

    function moveTouch(current: Touch, at: PixelPoint): void {
        if (current.phase === 'ignored') return
        pointer.set({ screen: at, isTouch: true })
        const moved = distance(at, current.start)
        if (current.phase === 'waiting') {
            if (strokes && moved > TOUCH_START_DISTANCE) startPainting()
            if (selects && moved > TAP_DISTANCE) ignoreTouch()
        }
        if (touch.current?.phase === 'painting') editor.drag(toLattice(at))
    }

    function liftTouch(current: Touch, at: PixelPoint): void {
        clearTimeout(current.timer)
        // A quick tap ends before painting starts, and still paints its tile
        if (current.phase === 'waiting') {
            if (strokes) startPainting()
            else {
                onPress(toLattice(at), {
                    isDouble: selects && isDoubleClick(at, 'touch'),
                })
            }
        }
        editor.release()
    }

    function endTouch(event: PointerEvent, wasCanceled: boolean): void {
        fingers.current.delete(event.pointerId)
        const current = touch.current
        if (current?.pointerId !== event.pointerId) return
        if (wasCanceled) {
            clearTimeout(current.timer)
            editor.release()
        } else liftTouch(current, onMap(event))
        touch.current = null
        pointer.set(null)
    }

    return {
        onPointerDown: (event) => {
            const at = onMap(event)
            if (event.pointerType === 'touch') {
                const isFirst = fingers.current.size === 0
                fingers.current.add(event.pointerId)
                if (isFirst) {
                    pointer.set({ screen: at, isTouch: true })
                    startTouch(event.pointerId, at)
                } else if (touch.current?.phase === 'waiting') ignoreTouch()
                return
            }
            pointer.set({ screen: at, isTouch: false })
            if (event.button === 2) {
                rightPress.current = {
                    start: at,
                    moved: false,
                    released: false,
                    menuRequested: false,
                }
            }
            if (event.button !== 0 || spaceHeld) return
            mouseIsDown.current = true
            onPress(toLattice(at), {
                addTiles: event.shiftKey,
                isDouble:
                    selects && !event.shiftKey && isDoubleClick(at, 'mouse'),
            })
        },
        onPointerMove: (event) => {
            const at = onMap(event)
            if (event.pointerType === 'touch') {
                const current = touch.current
                if (current?.pointerId === event.pointerId) {
                    moveTouch(current, at)
                }
                return
            }
            pointer.set({ screen: at, isTouch: false })
            const right = rightPress.current
            if (right && distance(at, right.start) > RIGHT_CLICK_DISTANCE) {
                right.moved = true
            }
            if (mouseIsDown.current) editor.drag(toLattice(at))
        },
        onPointerUp: (event) => {
            if (event.pointerType === 'touch') return endTouch(event, false)
            const right = rightPress.current
            if (event.button === 2 && right) {
                right.released = true
                if (right.menuRequested) {
                    rightPress.current = null
                    if (!right.moved) onOpenMenu(right.start)
                }
            }
            if (!mouseIsDown.current) return
            mouseIsDown.current = false
            editor.release()
        },
        onPointerCancel: (event) => {
            if (event.pointerType === 'touch') return endTouch(event, true)
            mouseIsDown.current = false
            editor.release()
        },
        onPointerLeave: () => {
            if (!touch.current) pointer.set(null)
        },
        // Windows sends this when the right button is let go, and other systems when it's pressed,
        // before it's known whether it will be a drag. The menu opens once both have happened
        onContextMenu: (event) => {
            event.preventDefault()
            const right = rightPress.current
            if (!right) return
            right.menuRequested = true
            if (!right.released) return
            rightPress.current = null
            if (!right.moved) onOpenMenu(right.start)
        },
    }
}
