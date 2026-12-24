// Anything that means the reader has started moving around on their own
const READER_EVENTS = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const

/**
 * Jumps to a section, then again once the page's fonts have loaded, since swapping them in changes
 * how the text above wraps and moves the section. The second jump is skipped if the reader has
 * started scrolling. Returns a function that cancels it, for when they leave the page
 */
export function scrollToSection(section: HTMLElement): () => void {
    let waiting = true
    function cancel(): void {
        waiting = false
        for (const event of READER_EVENTS)
            window.removeEventListener(event, cancel)
    }
    for (const event of READER_EVENTS)
        window.addEventListener(event, cancel, { passive: true })

    section.scrollIntoView({ behavior: 'instant' })
    void document.fonts.ready.then(() => {
        if (waiting) section.scrollIntoView({ behavior: 'instant' })
        cancel()
    })
    return cancel
}
