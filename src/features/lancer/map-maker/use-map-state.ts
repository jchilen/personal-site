import { useEffect, useReducer, useState, type Dispatch } from 'react'
import {
    createAutosave,
    loadAutosave,
    setAside,
    undismissedBackup,
} from './autosave'
import {
    EMPTY_STATE,
    mapReducer,
    type MapAction,
    type MapState,
} from './map-reducer'

/** The map, its undo history, and the legend, saved in this browser shortly after each change */
export function useMapState(): {
    state: MapState
    dispatch: Dispatch<MapAction>
    /** A map that didn't load, as it was stored, now or on a visit whose message wasn't dismissed */
    movedAside: string | null
} {
    const [last] = useState(loadAutosave)
    const [movedAside] = useState(() => last.rejected ?? undismissedBackup())
    const [state, dispatch] = useReducer(mapReducer, {
        ...EMPTY_STATE,
        doc: last.doc,
    })
    const { doc } = state
    const [autosave] = useState(() => createAutosave(doc))

    const { rejected } = last
    useEffect(() => {
        if (rejected !== null) setAside(rejected)
    }, [rejected])

    useEffect(() => {
        if (doc) autosave.schedule(doc)
    }, [doc, autosave])

    // Don't lose a change made just before leaving. Phones may never fire pagehide when an app is
    // closed from the background, so also save whenever the page is hidden
    useEffect(() => {
        const saveIfHidden = (): void => {
            if (document.visibilityState === 'hidden') autosave.flush()
        }
        window.addEventListener('pagehide', autosave.flush)
        document.addEventListener('visibilitychange', saveIfHidden)
        return () => {
            window.removeEventListener('pagehide', autosave.flush)
            document.removeEventListener('visibilitychange', saveIfHidden)
            autosave.flush()
        }
    }, [autosave])

    return { state, dispatch, movedAside }
}
