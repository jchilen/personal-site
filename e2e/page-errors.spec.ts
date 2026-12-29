import { expect, test, type Page } from '@playwright/test'
import { openMap } from './map-helpers'
import { DEFAULT_LEGEND, seedMap } from './seed-map'

const MAP = {
    version: 1,
    grid: { kind: 'hex', cols: 12, rows: 10 },
    tiles: [['3,3', { color: '#e66e6a', height: 2 }]],
    zones: [],
    legend: DEFAULT_LEGEND,
    customZoneTypes: [],
    zoneStampSizes: {},
}

/** Files a deploy has removed. The server answers with the site's own page instead of an error */
async function removeFile(page: Page, name: string): Promise<void> {
    await page.route(`**/${name}*`, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
}

test('a page whose file is gone says so, and Reload brings it back', async ({
    page,
}) => {
    await seedMap(page, MAP)
    await removeFile(page, 'map-maker-page.tsx')
    await page.goto('/lancer/map-maker')
    const title = page.getByRole('heading', { name: 'Something went wrong' })
    await expect(title).toBeFocused()
    await page.unrouteAll()
    await page.getByRole('button', { name: 'Reload' }).click()
    await expect(page.getByRole('application')).toBeVisible()
    await expect(title).toHaveCount(0)
})

test('leaving a page that failed shows the next one', async ({ page }) => {
    await page.goto('/tools/safe-lead-calculator')
    await removeFile(page, 'map-maker-page.tsx')
    // The same as following a link inside the site
    await page.evaluate(() => {
        history.pushState({}, '', '/lancer/map-maker')
        dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(
        page.getByRole('heading', { name: 'Something went wrong' }),
    ).toBeVisible()
    await page.goBack()
    await expect(
        page.getByRole('heading', { level: 1, name: 'Is the Lead Safe?' }),
    ).toBeVisible()
})

test('without the color picker, the rest of the map maker still works', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'phones get the panels in a drawer')
    await removeFile(page, 'color-picker.tsx')
    await openMap(page, MAP)
    const color = page.getByRole('button', { name: /, color$/ })
    await color.click()
    await expect(page.getByRole('alert')).toContainText(
        "The color picker didn't load.",
    )
    await expect(page.getByRole('application')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('radio', { name: 'Size 2' }).click()
    await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue(
        'Size 2',
    )

    await page.unrouteAll()
    await color.click()
    await page.getByRole('button', { name: 'Reload' }).click()
    await color.click()
    await expect(page.getByRole('slider', { name: 'Hue' })).toBeVisible()
    await expect(page.getByRole('application')).toBeVisible()
})
