import { useEffect, useRef, type RefObject } from 'react'
import { useGesture } from '@use-gesture/react'
import type { PixelPoint } from '@/lib/grid/types'
import { trackCtrlKey } from './held-keys'
import { wheelAction } from './input-mapping'
import type { Viewport } from './viewport-store'
import { NO_TURN, turnWheel } from './zoom-ladder'

// Which mouse buttons can start a drag, as PointerEvent.buttons counts them
const LEFT = 1
const RIGHT = 2
const MIDDLE = 4

type MapGestureOptions = {
    viewport: Viewport
    swapZoom: boolean
    /** Space is down, so dragging with the left button pans too */
    spaceHeld: boolean
    /** A finger is painting, so another one doesn't pan */
    isMidStroke: () => boolean
}

/** Zooms and pans the map with the wheel, mouse drags, and two fingers */
export function useMapGestures(
    mapRef: RefObject<HTMLElement | null>,
    { viewport, swapZoom, spaceHeld, isMidStroke }: MapGestureOptions,
): void {
    const wheelTurn = useRef(NO_TURN)
    const ctrlKey = useRef<ReturnType<typeof trackCtrlKey>>(null)

    useEffect(() => {
        const tracker = trackCtrlKey()
        ctrlKey.current = tracker
        return tracker.stop
    }, [])

    // This has no gesture to hook into: pressing the middle button starts the browser's own scrolling
    useEffect(() => {
        const map = mapRef.current
        const preventMiddle = (event: MouseEvent): void => {
            if (event.button === 1) event.preventDefault()
        }
        map?.addEventListener('mousedown', preventMiddle)
        return () => {
            map?.removeEventListener('mousedown', preventMiddle)
        }
    }, [mapRef])

    /** A point in the window, measured from the map's corner instead */
    function onMap([x, y]: readonly [number, number]): PixelPoint {
        const box = mapRef.current?.getBoundingClientRect()
        return { x: x - (box?.left ?? 0), y: y - (box?.top ?? 0) }
    }

    useGesture(
        {
            onWheel: ({ event, last }) => {
                // Shortly after the wheel stops, the library sends its last event a second time to
                // say so. Acting on it would zoom or scroll twice
                if (last) return
                event.preventDefault()
                const action = wheelAction(event, {
                    ctrlKeyHeld: ctrlKey.current?.isHeld() ?? false,
                    swapZoom,
                })
                if (action.type === 'pan') {
                    return viewport.panBy(action.dx, action.dy)
                }
                const point = onMap([event.clientX, event.clientY])
                if (action.type === 'pinch') {
                    const { zoom } = viewport.getState().view
                    return viewport.zoomAt(point, zoom * action.factor)
                }
                const { step, turn } = turnWheel(
                    wheelTurn.current,
                    action.notches,
                    event.timeStamp,
                )
                wheelTurn.current = turn
                if (step) viewport.stepAt(point, step)
            },
            onDrag: ({ event, buttons, first, delta: [dx, dy], memo }) => {
                const isTouch =
                    'pointerType' in event && event.pointerType === 'touch'
                // One finger, or a plain left drag, belongs to the current tool. Decided as the drag
                // starts, so letting go of Space partway through doesn't stop it. (The library's own
                // cancel() lets the first movement through)
                const pans: boolean = first
                    ? !isTouch && (buttons !== LEFT || spaceHeld)
                    : memo === true
                if (pans) viewport.panBy(dx, dy)
                return pans
            },
            onPinch: ({ first, origin, movement: [scale], memo }) => {
                // Decided as the second finger lands, and kept as null. The last event comes after the
                // stroke has ended, and would zoom all at once
                if (first ? isMidStroke() : memo === null) return null
                const point = onMap(origin)
                const start: { zoom: number; last: PixelPoint } =
                    first || !memo
                        ? { zoom: viewport.getState().view.zoom, last: point }
                        : memo
                viewport.panBy(point.x - start.last.x, point.y - start.last.y)
                viewport.zoomAt(point, start.zoom * scale)
                return { zoom: start.zoom, last: point }
            },
        },
        {
            target: mapRef,
            // Browsers only let a wheel listener stop the page from scrolling if it says so up front
            eventOptions: { passive: false },
            drag: { pointer: { buttons: [LEFT, RIGHT, MIDDLE], keys: false } },
            // The library treats every Ctrl + wheel as a pinch. wheelAction decides that instead
            pinch: { pinchOnWheel: false, pointer: { touch: true } },
        },
    )
}
