import { AUTOSAVE_DELAY_MS } from './autosave'
import type { MapDoc } from './map-state'
import {
    isUntitled,
    savingStatus,
    type SavedMapEntry,
    type SavingStatus,
} from './saved-maps'
import { deleteMap, listMaps, saveCopy, saveMap } from './saved-maps-storage'

/** The map that's open, by the ID its saved map has or would get */
type OpenMap = { id: string; doc: MapDoc }

export type SavedMapsState = {
    /** Null until they're loaded, and if they can't be */
    maps: readonly SavedMapEntry[] | null
    /** The browser won't say what's in the list */
    isUnreadable: boolean
    /** The browser refused to save the open map, and hasn't saved it since */
    hasFailed: boolean
    /** Whether to say so. Once dismissed, it stays away until another save has worked */
    showsFailure: boolean
}

/** How saving the open map went */
export type SaveResult = SavingStatus | { kind: 'failed' }

const CHANNEL = 'map-maker-saved-maps'

/**
 * The maps saved in this browser. It saves the open one shortly after each change, for as long as its
 * name lets it, and keeps the list up to date with other tabs
 */
export class SavedMaps {
    #state: SavedMapsState = {
        maps: null,
        isUnreadable: false,
        hasFailed: false,
        showsFailure: false,
    }
    #listeners = new Set<() => void>()
    #channel: BroadcastChannel | null = null
    /** The last map it was given */
    #open: OpenMap | null = null
    /** Whether that has changes that aren't in the list yet */
    #isWaiting = false
    #timer: ReturnType<typeof setTimeout> | undefined
    #lists = 0

    // Arrow functions, so they can be passed to useSyncExternalStore as they are
    getState = (): SavedMapsState => this.#state

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener)
        return () => this.#listeners.delete(listener)
    }

    /** Loads the list, and again whenever another tab changes it, until the returned function is called */
    connect(): () => void {
        const channel = new BroadcastChannel(CHANNEL)
        channel.onmessage = () => void this.#refresh()
        this.#channel = channel
        void this.#refresh()
        return () => {
            channel.close()
            this.#channel = null
        }
    }

    /** Saves this map once it's been left alone for a moment */
    schedule(id: string, doc: MapDoc): void {
        if (this.#open?.id === id && this.#open.doc === doc) return
        // Nothing has gone wrong with this one yet
        if (this.#open && this.#open.id !== id) this.#failed(false)
        this.#open = { id, doc }
        this.#isWaiting = true
        this.#startTimer()
    }

    #startTimer(): void {
        clearTimeout(this.#timer)
        this.#timer = setTimeout(this.flush, AUTOSAVE_DELAY_MS)
    }

    /** Saves now if a change is waiting. For when the page is about to close */
    flush = (): void => {
        if (this.#isWaiting && this.#open)
            void this.saveNow(this.#open.id, this.#open.doc)
    }

    /** Saves this map right away, and says how it went */
    async saveNow(id: string, doc: MapDoc): Promise<SaveResult> {
        clearTimeout(this.#timer)
        const open = { id, doc }
        this.#open = open
        // Nothing to look up, and it can't save until it's changed again
        if (isUntitled(doc.name)) return { kind: 'untitled' }
        this.#isWaiting = false
        try {
            const { status, isChanged } = await saveMap(id, doc)
            if (isChanged) await this.#changed()
            // Something another tab saved that this one hasn't heard about
            else if (status.kind !== 'saving') await this.#refresh()
            if (status.kind === 'saving') this.#failed(false)
            // It can save once there's room, or its name is free
            else if (this.#open === open) this.#isWaiting = true
            return status
        } catch {
            if (this.#open === open) this.#isWaiting = true
            this.#failed(true)
            return { kind: 'failed' }
        }
    }

    /** Fails if the browser refuses */
    async copy(doc: MapDoc): Promise<void> {
        await saveCopy(doc)
        await this.#changed()
    }

    /** Fails if the browser refuses */
    async delete(id: string): Promise<void> {
        await deleteMap(id)
        await this.#changed()
    }

    /** Reads the list again, here and in every other tab */
    async #changed(): Promise<void> {
        this.#channel?.postMessage('changed')
        await this.#refresh()
    }

    async #refresh(): Promise<void> {
        this.#lists += 1
        const list = this.#lists
        const maps = await listMaps().catch(() => null)
        // A later one can finish first
        if (list !== this.#lists) return
        this.#update({ maps, isUnreadable: maps === null })
        // What kept the open map from saving may be gone
        if (this.#isWaiting && this.#open && maps) {
            const { id, doc } = this.#open
            const status = savingStatus({ id, name: doc.name }, maps)
            if (status.kind === 'saving') this.#startTimer()
        }
    }

    dismissFailure = (): void => this.#update({ showsFailure: false })

    #failed(hasFailed: boolean): void {
        if (hasFailed !== this.#state.hasFailed)
            this.#update({ hasFailed, showsFailure: hasFailed })
    }

    #update(changes: Partial<SavedMapsState>): void {
        this.#state = { ...this.#state, ...changes }
        for (const listener of this.#listeners) listener()
    }
}
