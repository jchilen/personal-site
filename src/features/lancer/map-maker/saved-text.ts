import { LOCK_REASONS } from './lock-reasons'
import { MAX_SAVED, type SavingStatus } from './saved-maps'
import type { SaveResult } from './saved-maps-store'

// What the page says about the maps and sets saved in this browser

export const STORAGE_REFUSED =
    "Your browser couldn't save this map. It's still open, and nothing is lost."

export const cannotListText = "Your browser couldn't open your saved maps."

/** `Your browser couldn't delete "Warehouse".` */
export function refusedText(
    action: 'open' | 'rename' | 'delete',
    name: string,
): string {
    return `Your browser couldn't ${action} "${name}".`
}

/** The window with saved sets of either kind */
export const SETS_TEXT = {
    objectTypes: {
        title: 'Saved object types',
        field: 'Save current object types as',
        one: 'type',
        refused:
            "Your browser couldn't save these object types. They're still in Objects, and nothing is lost.",
        cannotList: "Your browser couldn't open your saved object types.",
    },
    customZones: {
        title: 'Saved custom zones',
        field: 'Save current custom zones as',
        one: 'zone',
        refused:
            "Your browser couldn't save these custom zones. They're still in Zones, and nothing is lost.",
        cannotList: "Your browser couldn't open your saved custom zones.",
    },
} as const

/** Why a named map isn't saving itself, or null if it is or has no name yet */
export function notSavingWarning(status: SavingStatus): string | null {
    if (status.kind === 'full') return LOCK_REASONS.savedMapsFull
    return status.kind === 'taken'
        ? `Another saved map is named "${status.name}". This one will not save automatically until it has a unique name.`
        : null
}

/** Under the map's name for as long as it has none */
export const NAME_HINT =
    'Give your map a unique name to keep it in your saved maps.'

/** The same for the open map in the list, where a map without a name needs a reason too */
export function notSavingLine(status: SaveResult): string | null {
    switch (status.kind) {
        case 'saving':
            return null
        case 'untitled':
            return 'Not saved until it has a name'
        case 'taken':
            return `Not saving: another saved map is named "${status.name}"`
        case 'full':
            return `Not saving: you have ${MAX_SAVED} saved maps`
        case 'failed':
            return "Not saving: your browser couldn't store it"
    }
}

/** What the question says when the open map would be lost */
export function leaveText(
    name: string,
    reason: SaveResult,
    hasRoom: boolean,
): { title: string; text: string } {
    const title =
        reason.kind === 'untitled'
            ? `"${name}" isn't saved.`
            : "This map isn't saving."
    if (!hasRoom) return { title, text: LOCK_REASONS.savedMapsFull }
    switch (reason.kind) {
        case 'taken':
            return {
                title,
                text: 'Give it a unique name to keep it in Saved maps.',
            }
        case 'failed':
            return {
                title,
                text: "Your browser couldn't store it. Download it to keep a copy.",
            }
        default:
            return { title, text: 'Give it a name to keep it in Saved maps.' }
    }
}

/** "saved today at 6:12 PM", "saved yesterday", or "saved Dec 3", with the year if it's another one */
export function savedWhen(
    savedAt: number,
    now: Date,
    { hasTime = false }: { hasTime?: boolean } = {},
): string {
    const date = new Date(savedAt)
    const daysAgo = (days: number): string =>
        new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - days,
        ).toDateString()
    const isThisYear = date.getFullYear() === now.getFullYear()
    const day =
        date.toDateString() === daysAgo(0)
            ? 'today'
            : date.toDateString() === daysAgo(1)
              ? 'yesterday'
              : date.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    ...(!isThisYear && { year: 'numeric' }),
                })
    if (!hasTime) return `saved ${day}`
    const time = date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
    })
    return `saved ${day} at ${time}`
}
