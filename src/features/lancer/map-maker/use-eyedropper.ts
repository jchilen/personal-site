import { useSyncExternalStore } from 'react'
import type { Eyedropper } from './eyedropper'

/** Whether the eyedropper is on, rendering again when that changes */
export function useEyedropper(eyedropper: Eyedropper): boolean {
    return useSyncExternalStore(eyedropper.subscribe, eyedropper.isOn)
}
