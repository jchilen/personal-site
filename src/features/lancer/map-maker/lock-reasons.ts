import type { MapSide } from './viewport'

/** Why a control can't be used right now, shown as its tooltip while it's locked */
export const LOCK_REASONS = {
    noMap: 'Make a map first',
    noGridType: 'Pick hex or square',
    nothingToUndo: 'Nothing to undo',
    nothingToRedo: 'Nothing to redo',
    // TODO(phase 9): temporary, for controls that a later phase builds. None should be left by then
    notReady: 'Not ready yet',
} as const

/** Why the pan pad can't go any further that way */
export function atSideReason(side: MapSide): string {
    return `Already at the ${side} edge`
}
