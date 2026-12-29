import { expect, test } from '@playwright/test'
import { expectNoBlankSpace } from './chapter-helpers'

const PAGE = '/lancer/survivability'

// Short enough that the longest chapter doesn't fit, but the shortest does
for (const [width, height] of [
    [1280, 760],
    [1280, 600],
    [700, 600],
    [375, 667],
]) {
    test(`Methodology chapters don't scroll into blank space at ${width} × ${height}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height })
        await page.goto(PAGE)
        await page.getByRole('button', { name: 'Methodology' }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expectNoBlankSpace(page)
    })
}

test('a Methodology chapter opens at its top, whatever was scrolled before', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'needs a mouse')
    await page.setViewportSize({ width: 1280, height: 600 })
    await page.goto(PAGE)
    await page.getByRole('button', { name: 'Methodology' }).click()
    const chapter = (name: string) => page.getByRole('tab', { name })
    const heading = (name: string) =>
        page.getByRole('tabpanel').getByRole('heading', { name })

    await chapter('Total HP').click()
    await page.getByRole('tabpanel').hover()
    await page.mouse.wheel(0, 5000)
    await expect(heading('Total HP')).not.toBeInViewport()
    await chapter('Blasts to kill').click()
    await expect(heading('Blasts to kill')).toBeInViewport()
    await chapter('Total HP').click()
    await expect(heading('Total HP')).toBeInViewport()
})

// A row of chips in the first, and a list too tall for the window in the second
for (const [width, height] of [
    [600, 700],
    [700, 400],
]) {
    test(`the chapter list scrolls without showing a scrollbar at ${width} × ${height}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height })
        await page.goto(PAGE)
        await page.getByRole('button', { name: 'Methodology' }).click()
        const chapters = page.getByRole('tablist', { name: 'Chapters' })
        await expect(chapters).toHaveCSS('scrollbar-width', 'none')

        const last = chapters.getByRole('tab').last()
        await expect(last).not.toBeInViewport()
        await chapters.getByRole('tab').first().focus()
        await page.keyboard.press('End')
        await expect(last).toBeFocused()
        await expect(last).toBeInViewport({ ratio: 0.95 })
    })
}
