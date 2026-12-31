import type { CellId } from '@/lib/grid/types'
import type { MapContent } from './map-state'
import { zoneDrawingOrder, zoneLook } from './zones'

/** A color from the map, and whether it was an object's or a zone's */
export type TakenColor = { color: string; layer: 'object' | 'zone' }

/** What a picked color is for: something on the map, or the map's own background or grid */
export type ColorUse = TakenColor['layer'] | 'map'

/** The color to take from a tile: its object's, or its top zone's. Null if it's empty */
export function colorAt(
    { tiles, zones }: Pick<MapContent, 'tiles' | 'zones'>,
    id: CellId,
): TakenColor | null {
    const fill = tiles.get(id)
    if (fill) return { color: fill.color, layer: 'object' }
    const top = [...zones]
        .filter(([, cells]) => cells.has(id))
        .map(([zone]) => zone)
        .sort(zoneDrawingOrder)
        .at(-1)
    return top === undefined
        ? null
        : { color: zoneLook(top).color, layer: 'zone' }
}

/**
 * Takes a color from the map for the color picker, one at a time. It's kept outside React, since the
 * picker and the map are far apart, and a press on the map has to know about it before anything renders
 */
export class Eyedropper {
    #isOn = false
    #ownsPress = false
    #onPick: ((taken: TakenColor) => void) | null = null
    #listeners = new Set<() => void>()

    isOn = (): boolean => this.#isOn

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener)
        return () => this.#listeners.delete(listener)
    }

    #set(isOn: boolean): void {
        if (this.#isOn === isOn) return
        this.#isOn = isOn
        for (const listener of this.#listeners) listener()
    }

    /** The open picker's. It's turned off along with the picker */
    connect(onPick: (taken: TakenColor) => void): () => void {
        this.#onPick = onPick
        return () => {
            this.#onPick = null
            this.stop()
        }
    }

    start(): void {
        this.#ownsPress = true
        this.#set(true)
    }

    stop(): void {
        this.#set(false)
    }

    /** Takes a color and turns off. With none there, it stays on */
    pick(taken: TakenColor | null): void {
        if (taken === null) return
        this.#onPick?.(taken)
        this.stop()
    }

    /** Called as each press on the map begins */
    startPress(): void {
        this.#ownsPress = this.#isOn
    }

    /** True until the next press on the map, even once this one has picked a color. It must not close the picker */
    ownsPress = (): boolean => this.#ownsPress

    /** Whether a press outside the picker was only the eyedropper's, on the map */
    keepsOpen = (target: EventTarget | null): boolean =>
        this.#ownsPress &&
        target instanceof Element &&
        target.closest('[role="application"]') !== null
}
