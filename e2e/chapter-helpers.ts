import { expect, type Page } from '@playwright/test'

/**
 * Opens every chapter of the open dialog, scrolls each as far as it goes, and checks that it stops at
 * the end of its text instead of going on into blank space
 */
export async function expectNoBlankSpace(page: Page): Promise<void> {
    const dialog = page.getByRole('dialog')
    for (const tab of await dialog.getByRole('tab').all()) {
        await tab.click()
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        const blank = await page.getByRole('tabpanel').evaluate((panel) => {
            const text = panel.lastElementChild
            const list = panel.closest('[role=dialog]')
            // The row with Back and Next, right under the chapter
            const footer = list?.querySelector('p.tabular-nums')?.parentElement
            if (!text || !footer) throw new Error('Not a chapter')
            const end = (): number => text.getBoundingClientRect().bottom
            const start = end()
            const scrollAll = (top: number): void => {
                for (let el = text.parentElement; el; el = el.parentElement) {
                    el.scrollTop = top
                }
            }
            scrollAll(100_000)
            const scrolled = start - end()
            const under = footer.getBoundingClientRect().top - end()
            scrollAll(0)
            // A chapter that fits has nowhere to go, and can have any space under it
            return scrolled > 0 ? under : 0
        })
        // The usual space around the text
        expect(blank, await tab.innerText()).toBeLessThanOrEqual(25)
    }
}
