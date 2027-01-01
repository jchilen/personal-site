import { expect, test } from '@playwright/test'

// Firefox logs a warning for each one, and these tests don't run in it
test('a page whose address names no section looks up no empty ID', async ({
    page,
}) => {
    await page.addInitScript(() => {
        const original = document.getElementById.bind(document)
        document.getElementById = (id) => {
            if (id === '') document.documentElement.dataset.emptyId = 'true'
            return original(id)
        }
    })
    const html = page.locator('html')
    for (const path of ['/', '/lancer/map-maker']) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(html).not.toHaveAttribute('data-empty-id')
    }
})

test('a page still opens at the section its address names', async ({
    page,
}) => {
    await page.goto('/#contact')
    await expect(page.locator('#contact')).toBeInViewport()
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})
