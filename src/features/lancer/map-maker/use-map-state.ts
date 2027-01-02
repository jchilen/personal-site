import { useEffect, useReducer, useState, type Dispatch } from 'react'
import {
    createAutosave,
    loadAutosave,
    loadOpenId,
    setAside,
    storeOpenId,
    undismissedBackup,
} from './autosave'
import {
    EMPTY_STATE,
    mapReducer,
    type EditAction,
    type OpenAction,
    type MapState,
} from './map-reducer'
import { useSaveOnLeave } from './use-save-on-leave'

/** The map, its undo history, and the legend, saved in this browser shortly after each change */
export function useMapState(): {
    state: MapState
    dispatch: Dispatch<EditAction>
    /** The open map's ID among the saved maps. It has one even while it isn't saved */
    openId: string
    /** Opens another map. Without an ID, it isn't one of the saved maps yet */
    replaceMap: (action: OpenAction, id?: string) => void
    /** A map that didn't load, as it was stored, now or on a visit whose message wasn't dismissed */
    movedAside: string | null
} {
    const [last] = useState(loadAutosave)
    const [movedAside] = useState(() => last.rejected ?? undismissedBackup())
    const [state, dispatch] = useReducer(mapReducer, {
        ...EMPTY_STATE,
        doc: last.doc,
    })
    const [lastId] = useState(loadOpenId)
    const [openId, setOpenId] = useState(lastId)
    const { doc } = state
    const [autosave] = useState(() => createAutosave(doc))

    const { rejected } = last
    useEffect(() => {
        if (rejected !== null) setAside(rejected)
    }, [rejected])

    // A map from before they had IDs keeps the one it just got, even if it isn't changed
    useEffect(() => storeOpenId(lastId), [lastId])

    useEffect(() => {
        if (doc) autosave.schedule(doc, openId)
    }, [doc, openId, autosave])

    useSaveOnLeave(autosave.flush)

    function replaceMap(
        action: OpenAction,
        id: string = crypto.randomUUID(),
    ): void {
        dispatch(action)
        setOpenId(id)
    }

    return { state, dispatch, openId, replaceMap, movedAside }
}
