import { expect, test, type Page } from '@playwright/test'
import {
    expectNoAxeViolations,
    mapName,
    openMap,
    renameMap,
    showMapName,
    tool,
} from './map-helpers'
import {
    expectSavedMaps,
    fullList,
    refuseToStore,
    savedMaps,
    seedSavedMaps,
} from './saved-maps'
import { namedMap } from './seed-map'

const UNTITLED = namedMap('Untitled map')
const TAKEN =
    'Another saved map is named "Warehouse". This one will not save automatically until it has a unique name.'
const HINT = 'Give your map a unique name to keep it in your saved maps.'
const FULL = 'You have 50 saved maps. Delete one to make room.'
const REFUSED =
    "Your browser couldn't save this map. It's still open, and nothing is lost."

const tilesOf = async (page: Page, name: string): Promise<number> =>
    JSON.parse((await savedMaps(page))[name] ?? '{"tiles":[]}').tiles.length

async function eraseCorner(page: Page): Promise<void> {
    await tool(page, 'Erase').click()
    await expect(async () => {
        // By its number, since on a phone the eraser sizes come up and move the map
        const number = await page
            .getByRole('application')
            .getByText('2', { exact: true })
            .boundingBox({ timeout: 500 })
        if (!number) throw new Error('Not on the page')
        const { x, y, width, height } = number
        await page.mouse.click(x + width / 2, y + height / 2)
        await expect(
            page.getByRole('button', { name: 'Undo' }),
        ).toHaveAttribute('aria-disabled', 'false', { timeout: 500 })
    }).toPass()
}

test('an untitled map isn’t saved until it has a name, then every change is', async ({
    page,
    isMobile,
}) => {
    await openMap(page, UNTITLED)
    // The working copy is saved by then, and so would this one be
    await eraseCorner(page)
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    JSON.parse(localStorage.getItem('map-maker-map') ?? '')
                        .tiles.length,
            ),
        )
        .toBe(1)
    await expectSavedMaps(page, [])

    await renameMap(page, isMobile, 'Warehouse')
    await expectSavedMaps(page, ['Warehouse'])
    expect(await tilesOf(page, 'Warehouse')).toBe(1)

    await page.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(() => tilesOf(page, 'Warehouse')).toBe(2)
})

test('renaming a map renames the saved one, also after a reload', async ({
    page,
    isMobile,
}) => {
    await openMap(page, namedMap('Warehouse'))
    await expectSavedMaps(page, ['Warehouse'])
    await renameMap(page, isMobile, 'Bridge')
    await expectSavedMaps(page, ['Bridge'])
    await page.reload()
    await renameMap(page, isMobile, 'Harbor')
    await expectSavedMaps(page, ['Harbor'])
})

test('a taken name stops it from saving, and a unique one starts it again', async ({
    page,
    isMobile,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [{ name: 'Warehouse', map: UNTITLED }])
    await expectSavedMaps(page, ['Bridge', 'Warehouse'])

    await showMapName(page, isMobile)
    await expect(page.getByText(TAKEN)).toHaveCount(0)
    // It follows the typing, before anything is saved
    await mapName(page).fill('  warehouse ')
    await expect(mapName(page)).toBeFocused()
    await expect(page.getByText(TAKEN)).toBeVisible()
    await expect(mapName(page)).toHaveAccessibleDescription(TAKEN)
    await mapName(page).press('End')
    await mapName(page).pressSequentially('2')
    await expect(page.getByText(TAKEN)).toHaveCount(0)
    await mapName(page).fill('Warehouse')
    await expect(page.getByText(TAKEN)).toBeVisible()
    await expect(page.getByText(HINT)).toHaveCount(0)
    await mapName(page).press('Escape')
    await expect(mapName(page)).toHaveValue('Bridge')
    await expect(page.getByText(TAKEN)).toHaveCount(0)

    await mapName(page).fill('  warehouse ')
    await mapName(page).press('Enter')
    await expect(mapName(page)).not.toBeFocused()
    await expect(page.getByText(TAKEN)).toBeVisible()
    await expect(mapName(page)).toHaveAccessibleDescription(TAKEN)
    await expectNoAxeViolations(page)

    if (isMobile) await page.keyboard.press('Escape')
    await eraseCorner(page)
    await page.reload()
    await expect(page.getByRole('application')).toBeVisible()
    await expectSavedMaps(page, ['Bridge', 'Warehouse'])
    expect(await tilesOf(page, 'Bridge')).toBe(2)
    expect(await tilesOf(page, 'Warehouse')).toBe(2)

    await showMapName(page, isMobile)
    await expect(page.getByText(TAKEN)).toBeVisible()
    await mapName(page).fill('Warehouse roof')
    await expect(page.getByText(TAKEN)).toHaveCount(0)
    await mapName(page).press('Enter')
    await expectSavedMaps(page, ['Warehouse', 'Warehouse roof'])
    expect(await tilesOf(page, 'Warehouse roof')).toBe(1)
})

test('with 50 saved maps, a map that starts saving doesn’t, and says why', async ({
    page,
    isMobile,
}) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, fullList(UNTITLED))
    await showMapName(page, isMobile)
    await expect(page.getByText(FULL)).toHaveCount(0)
    await expect(page.getByText(HINT)).toBeVisible()
    await mapName(page).fill('Warehouse')
    await expect(page.getByText(FULL)).toBeVisible()
    await expect(page.getByText(HINT)).toHaveCount(0)
    await mapName(page).press('Enter')
    await expect(page.getByText(FULL)).toBeVisible()
    await page.reload()
    await expect(page.getByRole('application')).toBeVisible()
    expect(Object.keys(await savedMaps(page))).toHaveLength(50)
    expect(await savedMaps(page)).not.toHaveProperty('Warehouse')
})

test('a map already in a full list still saves', async ({ page, isMobile }) => {
    await openMap(page, namedMap('Map 50'))
    await expectSavedMaps(page, ['Map 50'])
    await seedSavedMaps(page, fullList(UNTITLED).slice(0, 49))
    await renameMap(page, isMobile, 'Warehouse')
    await expect.poll(() => tilesOf(page, 'Warehouse')).toBe(2)
    await expect(page.getByText(FULL)).toHaveCount(0)
})

test('another tab’s name counts right away, and is free once that map is renamed', async ({
    page,
    context,
    isMobile,
}) => {
    await openMap(page, namedMap('Warehouse'))
    await expectSavedMaps(page, ['Warehouse'])
    const other = await context.newPage()
    await openMap(other, UNTITLED)
    await showMapName(other, isMobile)
    // A map of its own, not the one it found in storage
    await other.evaluate(() => localStorage.removeItem('map-maker-open-map'))
    await seedOpen(other)
    await showMapName(other, isMobile)
    await mapName(other).fill('Warehouse')
    await mapName(other).press('Enter')
    await expect(other.getByText(TAKEN)).toBeVisible()

    await renameMap(page, isMobile, 'Bridge')
    await expect(other.getByText(TAKEN)).toHaveCount(0)
    await expectSavedMaps(other, ['Bridge', 'Warehouse'])
})

/** Reloads with the untitled map open, without the first tab's map */
async function seedOpen(page: Page): Promise<void> {
    await page.goto('about:blank')
    await page.goto('/lancer/map-maker')
    await expect(page.getByRole('application')).toBeVisible()
}

test('when the browser refuses to store it, the map stays open and says so', async ({
    page,
    isMobile,
}) => {
    await openMap(page, UNTITLED)
    await refuseToStore(page)
    await renameMap(page, isMobile, 'Warehouse')
    const notice = page.getByText(REFUSED)
    await expect(notice).toBeVisible()
    await expectNoAxeViolations(page)
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice).toHaveCount(0)
    // It still works, and the working copy still has it
    await eraseCorner(page)
    await page.reload()
    await expect(page.getByRole('application')).toBeVisible()
    await expectSavedMaps(page, ['Warehouse'])
    expect(await tilesOf(page, 'Warehouse')).toBe(1)
    await expect(notice).toHaveCount(0)
})

test('a browser without a database still works', async ({ page, isMobile }) => {
    await page.addInitScript(() =>
        Object.defineProperty(window, 'indexedDB', { value: undefined }),
    )
    await openMap(page, namedMap('Warehouse'))
    await expect(page.getByText(REFUSED)).toBeVisible()
    await renameMap(page, isMobile, 'Bridge')
    await page.reload()
    await showMapName(page, isMobile)
    await expect(mapName(page)).toHaveValue('Bridge')
})
