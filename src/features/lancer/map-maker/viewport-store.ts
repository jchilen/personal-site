import { prefersReducedMotion } from '@/lib/motion'
import type { PixelPoint, Size } from '@/lib/grid/types'
import {
    fitView,
    limitView,
    minZoom,
    resizeView,
    revealBox,
    viewAtSide,
    zoomAround,
    roomForBox,
    type MapArea,
    type MapBox,
    type MapSide,
    type View,
} from './viewport'
import { nextZoomLevel, type ZoomDirection } from './zoom-ladder'

export type ViewportState = {
    view: View
    /** The whole map, in map pixels */
    map: MapArea
    /** The part of the map area that nothing covers */
    visible: Size
}

const GLIDE_MS = 180

const START: ViewportState = {
    view: { x: 0, y: 0, zoom: 1 },
    map: { width: 1, height: 1 },
    visible: { width: 1, height: 1 },
}

/**
 * Holds the zoom and pan outside React, so a drag can move the map without redrawing it. Whatever
 * needs the view subscribes: the map moves its drawing directly, and only the small parts that show
 * numbers (rulers, zoom readout, pan pad) render again.
 */
export class Viewport {
    #state = START
    // Until someone zooms or pans, the map stays fitted as the window changes size
    #fitted = true
    #listeners = new Set<() => void>()
    #frame = 0
    // Where a glide is heading, so a second click adds to the first instead of cutting it short
    #target: View | null = null

    // Arrow functions, so they can be passed to useSyncExternalStore as they are
    getState = (): ViewportState => this.#state

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener)
        return () => this.#listeners.delete(listener)
    }

    /** Shows a map from the start, fitted */
    open(map: Size): void {
        this.#stop()
        this.#fitted = true
        this.#state = { ...this.#state, map }
        this.#show(fitView(map, this.#state.visible))
    }

    /** Something opened or closed over the map. It glides just enough to stay within its limits */
    setCovered(visible: Size): void {
        const wasFitted = this.#fitted
        this.#state = { ...this.#state, visible }
        this.#glide((view) => view)
        this.#fitted = wasFitted
    }

    /**
     * Lets the map be moved far enough to see a box that's past its edge, and glides there. With null, the
     * map goes back within its limits
     */
    makeRoom(box: MapBox | null): void {
        const { map, visible } = this.#state
        if (!box && !map.room) return
        const wasFitted = this.#fitted
        const { width, height } = map
        const room = box ? roomForBox(box, map) : undefined
        const area: MapArea = { width, height, ...(room && { room }) }
        this.#state = { ...this.#state, map: area }
        this.#glide((view) =>
            box ? revealBox(view, box, area, visible) : view,
        )
        this.#fitted = wasFitted
    }

    setVisible(visible: Size): void {
        const { view, map, visible: before } = this.#state
        if (
            visible.width === before.width &&
            visible.height === before.height
        ) {
            return
        }
        const current = this.#target ?? view
        this.#stop()
        this.#state = { ...this.#state, visible }
        this.#show(
            this.#fitted
                ? fitView(map, visible)
                : resizeView(current, map, before, visible),
        )
    }

    // For the wheel, drags, and pinches, which already move smoothly

    panBy(dx: number, dy: number): void {
        const { x, y, zoom } = this.#state.view
        this.#move({ x: x + dx, y: y + dy, zoom })
    }

    zoomAt(point: PixelPoint, zoom: number): void {
        const { view, map, visible } = this.#state
        this.#move(zoomAround(view, point, zoom, map, visible))
    }

    /** One step of the wheel, toward the pointer */
    stepAt(point: PixelPoint, direction: ZoomDirection): void {
        this.zoomAt(point, this.#nextLevel(direction))
    }

    reveal(box: MapBox): void {
        const { view, map, visible } = this.#state
        const next = revealBox(view, box, map, visible)
        if (next.x !== view.x || next.y !== view.y) this.#move(next)
    }

    // For buttons and keys, which would otherwise jump

    /** Zooms around the middle of the view, or a point on the map in map pixels */
    step(direction: ZoomDirection, around?: PixelPoint): void {
        this.zoomTo(this.#nextLevel(direction), around)
    }

    zoomTo(zoom: number, around?: PixelPoint): void {
        const { map, visible } = this.#state
        const middle = { x: visible.width / 2, y: visible.height / 2 }
        this.#glide((view) => {
            const point = around
                ? {
                      x: around.x * view.zoom + view.x,
                      y: around.y * view.zoom + view.y,
                  }
                : middle
            return zoomAround(view, point, zoom, map, visible)
        })
    }

    /** Moves by a share of the view's size: (0.5, 0) shows half a view more to the right */
    panByViews(right: number, down: number): void {
        const { visible } = this.#state
        this.#glide(({ x, y, zoom }) => ({
            x: x - visible.width * right,
            y: y - visible.height * down,
            zoom,
        }))
    }

    goToSide(side: MapSide): void {
        const { map, visible } = this.#state
        this.#glide((view) => viewAtSide(view, side, map, visible))
    }

    /** Fits the map again, and keeps it fitted as the window changes size */
    fit(): void {
        const { map, visible } = this.#state
        this.#glide(() => fitView(map, visible))
        this.#fitted = true
    }

    #nextLevel(direction: ZoomDirection): number {
        const { view, map, visible } = this.#state
        const { zoom } = this.#target ?? view
        return nextZoomLevel(zoom, direction, minZoom(map, visible))
    }

    #stop(): void {
        cancelAnimationFrame(this.#frame)
        this.#frame = 0
        this.#target = null
    }

    #show(view: View): void {
        this.#state = { ...this.#state, view }
        for (const listener of this.#listeners) listener()
    }

    // Several events can arrive between two frames, and only the last one needs drawing
    #move(view: View): void {
        if (this.#target) this.#stop()
        const { map, visible } = this.#state
        this.#fitted = false
        this.#state = { ...this.#state, view: limitView(view, map, visible) }
        this.#frame ||= requestAnimationFrame(() => {
            this.#frame = 0
            this.#show(this.#state.view)
        })
    }

    #glide(next: (from: View) => View): void {
        const { view: from, map, visible } = this.#state
        const target = limitView(next(this.#target ?? from), map, visible)
        this.#stop()
        this.#fitted = false
        if (prefersReducedMotion()) return this.#show(target)

        this.#target = target
        const start = performance.now()
        const step = (now: number): void => {
            const time = Math.min(1, Math.max(0, (now - start) / GLIDE_MS))
            if (time === 1) {
                this.#stop()
                return this.#show(target)
            }
            const eased = 1 - (1 - time) ** 3
            const between = (a: number, b: number): number =>
                a + (b - a) * eased
            this.#frame = requestAnimationFrame(step)
            this.#show({
                x: between(from.x, target.x),
                y: between(from.y, target.y),
                zoom: between(from.zoom, target.zoom),
            })
        }
        this.#frame = requestAnimationFrame(step)
    }
}
