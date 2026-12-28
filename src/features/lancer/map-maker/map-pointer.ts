import type { PixelPoint } from '@/lib/grid/types'
import type { Viewport } from './viewport-store'

type Spot = {
    /** Measured from the map area's corner, in screen pixels */
    screen: PixelPoint
    isTouch: boolean
}

/**
 * Where the mouse or finger is over the map. It's kept outside React, so the ghost can follow it
 * without anything rendering again
 */
export class MapPointer {
    #viewport: Viewport
    #spot: Spot | null = null
    #listeners = new Set<() => void>()

    constructor(viewport: Viewport) {
        this.#viewport = viewport
    }

    getSpot = (): Spot | null => this.#spot

    /** Null when it leaves the map */
    set(spot: Spot | null): void {
        if (this.#spot === spot) return
        this.#spot = spot
        for (const listener of this.#listeners) listener()
    }

    /** The point on the map underneath, in map pixels */
    mapPoint = (): PixelPoint | null => {
        if (!this.#spot) return null
        const { x, y, zoom } = this.#viewport.getState().view
        const { screen } = this.#spot
        return { x: (screen.x - x) / zoom, y: (screen.y - y) / zoom }
    }

    /** Called when the pointer moves, and when the map moves under it */
    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener)
        const stopWatchingView = this.#viewport.subscribe(listener)
        return () => {
            this.#listeners.delete(listener)
            stopWatchingView()
        }
    }
}
