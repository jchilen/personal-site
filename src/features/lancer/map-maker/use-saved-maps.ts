import { useEffect, useState, useSyncExternalStore } from 'react'
import { useSaveOnLeave } from './use-save-on-leave'
import type { MapDoc } from './map-state'
import { savingStatus, type SavingStatus } from './saved-maps'
import { SavedMaps, type SavedMapsState } from './saved-maps-store'

/** The maps saved in this browser, with the open one saving itself among them */
export function useSavedMaps(
    openId: string,
    doc: MapDoc | null,
): SavedMapsState & { saved: SavedMaps; status: SavingStatus | null } {
    const [saved] = useState(() => new SavedMaps())
    const state = useSyncExternalStore(saved.subscribe, saved.getState)

    useEffect(() => saved.connect(), [saved])

    useEffect(() => {
        if (doc) saved.schedule(openId, doc)
    }, [openId, doc, saved])

    useSaveOnLeave(saved.flush)

    return {
        ...state,
        saved,
        status:
            doc &&
            savingStatus({ id: openId, name: doc.name }, state.maps ?? []),
    }
}
