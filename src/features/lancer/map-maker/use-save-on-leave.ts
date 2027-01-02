import { useEffect } from 'react'

/**
 * Saves a change made just before leaving the page. Phones may never fire pagehide when an app is
 * closed from the background, so it also saves whenever the page is hidden. `save` has to stay the same
 */
export function useSaveOnLeave(save: () => void): void {
    useEffect(() => {
        const saveIfHidden = (): void => {
            if (document.visibilityState === 'hidden') save()
        }
        window.addEventListener('pagehide', save)
        document.addEventListener('visibilitychange', saveIfHidden)
        return () => {
            window.removeEventListener('pagehide', save)
            document.removeEventListener('visibilitychange', saveIfHidden)
            save()
        }
    }, [save])
}
