import { LOCK_REASONS } from './lock-reasons'
import type { SavingStatus } from './saved-maps'

// What the page says about the maps and sets saved in this browser

/** Why a named map isn't saving itself, or null if it is or has no name yet */
export function notSavingWarning(status: SavingStatus): string | null {
    if (status.kind === 'full') return LOCK_REASONS.savedMapsFull
    return status.kind === 'taken'
        ? `Another saved map is named "${status.name}". This one will not save automatically until it has a unique name.`
        : null
}
