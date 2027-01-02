import { expect, test, type Page } from '@playwright/test'
import {
    expectNoAxeViolations,
    mapName,
    openMap,
    pickMapAction,
    showMapName,
} from './map-helpers'
import { namedMap, PAINTED_MAP } from './seed-map'

const HINT = 'Give your map a unique name to keep it in your saved maps.'

const storedName = (page: Page): Promise<string> =>
    page.evaluate(
        () => JSON.parse(localStorage.getItem('map-maker-map') ?? '{}').name,
    )

test('a map without a name is untitled, and clicking its name or the pencil edits it', async ({
    page,
    isMobile,
}) => {
    await openMap(page, PAINTED_MAP)
    await showMapName(page, isMobile)
    const name = mapName(page)
    await expect(name).toHaveValue('Untitled map')
    await expectNoAxeViolations(page)

    await name.click()
    await expect(name).toBeFocused()
    // WebKit drops the selection when the mouse lets go
    if (isMobile) await name.selectText()
    await page.keyboard.type('Warehouse')
    await page.keyboard.press('Enter')
    await expect(name).not.toBeFocused()
    await expect.poll(() => storedName(page)).toBe('Warehouse')

    await page.getByRole('button', { name: 'Rename Warehouse' }).click()
    await expect(name).toBeFocused()
    await page.keyboard.type('Bridge')
    await page.keyboard.press('Escape')
    await expect(name).toHaveValue('Warehouse')
    await expect(name).not.toBeFocused()
    // Escape only undid the typing
    await expect(name).toBeVisible()

    await name.fill('Bridge')
    await page.getByText('Map', { exact: true }).click()
    await expect(name).not.toBeFocused()
    await expect.poll(() => storedName(page)).toBe('Bridge')

    await page.reload()
    await showMapName(page, isMobile)
    await expect(name).toHaveValue('Bridge')
})

test('a name can’t be empty or longer than 60 characters', async ({
    page,
    isMobile,
}) => {
    await openMap(page, namedMap('Warehouse'))
    await showMapName(page, isMobile)
    const name = mapName(page)
    await name.fill('   ')
    await name.press('Enter')
    await expect(name).toHaveValue('Warehouse')

    await name.fill('a'.repeat(70))
    await name.press('Enter')
    await expect(name).toHaveValue('a'.repeat(60))
    await expect.poll(() => storedName(page)).toBe('a'.repeat(60))
    // It wraps, and makes nothing scroll sideways
    const scrolls = await page.evaluate(
        () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
    )
    expect(scrolls).toBe(false)
})

test('a hint to name the map shows for as long as it’s untitled', async ({
    page,
    isMobile,
}) => {
    await openMap(page, PAINTED_MAP)
    await showMapName(page, isMobile)
    const name = mapName(page)
    const hint = page.getByText(HINT)
    await expect(hint).toBeVisible()
    await expect(name).toHaveAccessibleDescription(HINT)

    // It follows the typing, before anything is saved
    await name.fill('Warehouse')
    await expect(name).toBeFocused()
    await expect(hint).toHaveCount(0)
    await expect(name).toHaveAccessibleDescription('')
    // An empty name isn't kept, so the map would still be untitled
    await name.fill('')
    await expect(hint).toBeVisible()
    await name.fill('Warehouse')
    await name.press('Escape')
    await expect(name).toHaveValue('Untitled map')
    await expect(hint).toBeVisible()

    await name.fill('Warehouse')
    await name.press('Enter')
    await expect.poll(() => storedName(page)).toBe('Warehouse')
    await expect(hint).toHaveCount(0)
})

test('a new map is untitled', async ({ page, isMobile }) => {
    await openMap(page, { ...namedMap('Untitled map'), tiles: [] })
    await pickMapAction(page, 'New map')
    await page.getByRole('radio', { name: 'Square' }).click()
    await page.getByRole('button', { name: 'Create map' }).click()
    await expect(
        page.getByRole('application', { name: 'square map' }),
    ).toBeVisible()
    await showMapName(page, isMobile)
    await expect(mapName(page)).toHaveValue('Untitled map')
})
