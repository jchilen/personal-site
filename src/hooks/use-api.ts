import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, requestJson } from '@/lib/api'

export type ApiState<T> =
    | { status: 'loading' }
    | { status: 'error'; error: string }
    // reloadError: why the last reload failed. The data from before it is kept
    | { status: 'success'; data: T; reloadError?: string }

/*
 * Pass `null` as the URL to wait, for when the request depends on something not ready yet.
 */
export function useApi<T>(url: string | null): {
    state: ApiState<T>
    reload: () => void
} {
    const [state, setState] = useState<ApiState<T>>({ status: 'loading' })
    const [version, setVersion] = useState(0)
    // Which URL the data on screen came from, so a failed request for another one can't keep it
    const loadedUrl = useRef<string | null>(null)

    useEffect(() => {
        if (url === null) return
        const controller = new AbortController()

        requestJson<T>(url, { signal: controller.signal })
            .then((data) => {
                loadedUrl.current = url
                setState({ status: 'success', data })
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                const message = errorMessage(error)
                const isReload = loadedUrl.current === url
                setState((current) =>
                    isReload && current.status === 'success'
                        ? { ...current, reloadError: message }
                        : { status: 'error', error: message },
                )
            })

        // Cancels the request if the component goes away (or the URL changes) before it finishes
        return () => controller.abort()
    }, [url, version])

    const reload = useCallback(() => setVersion((current) => current + 1), [])

    return { state, reload }
}
