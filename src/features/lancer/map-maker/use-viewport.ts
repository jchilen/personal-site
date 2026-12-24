import { useSyncExternalStore } from 'react'
import type { Viewport, ViewportState } from './viewport-store'

/** Something worked out from the zoom and pan. Renders again only when the answer changes */
export function useViewport<T extends string | number | boolean | object>(
    viewport: Viewport,
    // An object has to be one the state already holds, since a new one always counts as a change
    select: (state: ViewportState) => T,
): T {
    return useSyncExternalStore(viewport.subscribe, () =>
        select(viewport.getState()),
    )
}
