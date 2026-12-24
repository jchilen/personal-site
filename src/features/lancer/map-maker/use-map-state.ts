import { useEffect, useReducer, useState, type Dispatch } from 'react'
import { createAutosave, loadAutosave } from './autosave'
import {
    EMPTY_STATE,
    mapReducer,
    type MapAction,
    type MapState,
} from './map-reducer'

function loadState(): MapState {
    return { ...EMPTY_STATE, doc: loadAutosave() }
}

/** The map, its undo history, and the legend, saved in this browser shortly after each change */
export function useMapState(): {
    state: MapState
    dispatch: Dispatch<MapAction>
} {
    const [state, dispatch] = useReducer(mapReducer, null, loadState)
    const { doc } = state
    const [autosave] = useState(() => createAutosave(doc))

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

    return { state, dispatch }
}
