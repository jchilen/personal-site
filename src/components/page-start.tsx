import { useEffect, useEffectEvent, useRef } from 'react'
import { useLocation } from 'react-router'
import { scrollToSection } from '@/lib/scroll-to-section'

/**
 * Sets the scroll position and focus when a page opens. Render it beside the routes, inside the same
 * Suspense: its effect then waits until a page that has to be downloaded is really on screen
 */
export function PageStart() {
    const { pathname, hash } = useLocation()
    // The page focus was last moved for, so a real page change can be told apart from the first
    // load, a link to a heading on the same page, or StrictMode running the effect twice
    const focusedPathname = useRef(pathname)

    // A page opens at its top, or at the section its address names, like /#contact. The browser can't
    // do that itself, since it looks for the section before React has drawn it. Links to a section
    // on the page you're already on are left to the browser, so this is an Effect Event: it reads
    // the hash without the effect below running again each time the hash changes
    const scrollToStart = useEffectEvent(() => {
        // Most addresses don't name one, and Firefox warns about looking up an empty ID
        const id = hash.slice(1)
        const section = id ? document.getElementById(id) : null
        if (section) return scrollToSection(section)
        window.scrollTo(0, 0)
    })

    useEffect(() => {
        const cancelScroll = scrollToStart()

        // After moving to another page, focus its heading. Otherwise focus drops to the top of the
        // document and screen readers don't say a new page loaded. Each page's h1 has tabIndex -1
        // so it can take focus
        if (focusedPathname.current !== pathname) {
            focusedPathname.current = pathname
            document
                .querySelector<HTMLElement>('main h1')
                ?.focus({ preventScroll: true })
        }
        return cancelScroll
    }, [pathname])

    return null
}
