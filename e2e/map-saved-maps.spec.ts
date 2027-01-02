import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    expectNoAxeViolations,
    openMap,
    pickMapAction,
    renameMap,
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
const HOUR = 60 * 60 * 1000
const savedAgo = (hours: number): number => Date.now() - hours * HOUR

const WAREHOUSE = { name: 'Warehouse', map: UNTITLED, savedAt: savedAgo(100) }
const HARBOR = {
    name: 'Harbor',
    map: {
        ...UNTITLED,
        grid: { kind: 'square', cols: 20, rows: 8 },
        tiles: [],
    },
    savedAt: savedAgo(2000),
}

const savedWindow = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Saved maps' })
const rows = (page: Page): Locator => savedWindow(page).getByRole('listitem')
const row = (page: Page, name: string): Locator =>
    rows(page).filter({ has: page.getByText(name, { exact: true }) })
const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })

async function openList(page: Page): Promise<void> {
    await pickMapAction(page, 'Saved maps…')
    await expect(savedWindow(page)).toBeVisible()
}

const borderOf = (locator: Locator): Promise<string> =>
    locator.evaluate((element) => getComputedStyle(element).borderTopColor)

test('the open map comes first, then the newest, each with its picture and size', async ({
    page,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [HARBOR, WAREHOUSE])
    await expectSavedMaps(page, ['Bridge', 'Warehouse', 'Harbor'])
    await openList(page)
    await expect(savedWindow(page)).toContainText('3 of 50 saved maps')
    await expect(rows(page).nth(0)).toContainText(
        /^BridgeOpen now12 × 10 hex map, saved today at \d{1,2}:\d\d [AP]M$/,
    )
    await expect(rows(page).nth(1)).toContainText(
        /^Warehouse12 × 10 hex map, saved /,
    )
    await expect(rows(page).nth(2)).toContainText(
        /^Harbor20 × 8 square map, saved /,
    )
    await expect(savedWindow(page).getByTestId('map-picture')).toHaveCount(3)
    // The open map can't be opened or deleted
    await expect(rows(page).nth(0).getByRole('button')).toHaveCount(1)
    await expect(button(page, 'Download "Bridge"')).toBeVisible()
    expect(await borderOf(rows(page).nth(0))).not.toBe(
        await borderOf(rows(page).nth(1)),
    )
    await expectNoAxeViolations(page)
})

test('opening one replaces the map, and changes go to that one', async ({
    page,
    isMobile,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [HARBOR])
    await expectSavedMaps(page, ['Bridge', 'Harbor'])
    await openList(page)
    await button(page, 'Open "Harbor"').click()
    const area = page.getByRole('application', { name: '20 × 8 square map' })
    await expect(area).toBeFocused()
    await expect(savedWindow(page)).toHaveCount(0)

    await renameMap(page, isMobile, 'Docks')
    await expectSavedMaps(page, ['Bridge', 'Docks'])
    await page.reload()
    await expect(area).toBeVisible()
    await renameMap(page, isMobile, 'Pier')
    await expectSavedMaps(page, ['Bridge', 'Pier'])
})

test('only opening a map doesn’t make it the newest', async ({ page }) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [HARBOR, WAREHOUSE])
    await expectSavedMaps(page, ['Bridge', 'Warehouse', 'Harbor'])
    await openList(page)
    const line = row(page, 'Harbor').getByText(/^20 × 8 square map, saved /)
    const before = (await line.textContent()) ?? ''
    await button(page, 'Open "Harbor"').click()
    await expect(
        page.getByRole('application', { name: 'square map' }),
    ).toBeFocused()
    await openList(page)
    await expect(row(page, 'Harbor')).toContainText('Open now')
    await expect(line).toHaveText(before)
    await button(page, 'Open "Warehouse"').click()
    await openList(page)
    await expect(rows(page)).toContainText(['Warehouse', 'Bridge', 'Harbor'])
})

test('Save a copy adds one and stays on the open map', async ({ page }) => {
    await openMap(page, namedMap('Bridge'))
    await expectSavedMaps(page, ['Bridge'])
    await openList(page)
    await button(page, 'Save a copy').click()
    await expect(row(page, 'Bridge copy')).toBeVisible()
    await button(page, 'Save a copy').click()
    await expect(row(page, 'Bridge copy 2')).toBeVisible()
    await expect(savedWindow(page)).toContainText('3 of 50 saved maps')
    await expect(row(page, 'Bridge')).toContainText('Open now')
    const saved = await savedMaps(page)
    expect(JSON.parse(saved['Bridge copy'])).toEqual({
        ...JSON.parse(saved['Bridge']),
        name: 'Bridge copy',
    })
})

test('Save a copy locks at 50', async ({ page }) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, fullList(UNTITLED))
    await openList(page)
    const copy = button(page, 'Save a copy')
    await expect(copy).toHaveAttribute('aria-disabled', 'true')
    await copy.click({ force: true })
    await expect(savedWindow(page)).toContainText('50 of 50 saved maps')
    await copy.blur()
    await copy.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('tooltip')).toHaveText(
        'You have 50 saved maps. Delete one to make room.',
    )
    expect(Object.keys(await savedMaps(page))).toHaveLength(50)

    // Deleting one unlocks it
    await button(page, 'Delete "Map 7"').click()
    await page
        .getByRole('alertdialog', { name: 'Delete "Map 7"?' })
        .getByRole('button', { name: 'Delete' })
        .click()
    await expect(copy).toHaveAttribute('aria-disabled', 'false')
})

test('downloads the saved map’s own file', async ({ page }) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [HARBOR])
    await openList(page)
    const download = page.waitForEvent('download')
    await button(page, 'Download "Harbor"').click()
    const file = await download
    expect(file.suggestedFilename()).toBe('Harbor-square-20x8.json')
    expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual({
        ...HARBOR.map,
        name: 'Harbor',
    })
})

test('deleting asks first, then focus moves to the next row', async ({
    page,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [HARBOR, WAREHOUSE])
    await openList(page)
    const question = page.getByRole('alertdialog', {
        name: 'Delete "Warehouse"?',
    })
    await button(page, 'Delete "Warehouse"').click()
    await expect(question).toHaveAccessibleDescription("This can't be undone.")
    await expectNoAxeViolations(page)
    await question.getByRole('button', { name: 'Cancel' }).click()
    await expect(question).toHaveCount(0)
    await expect(button(page, 'Delete "Warehouse"')).toBeFocused()
    await expect(row(page, 'Warehouse')).toBeVisible()

    await button(page, 'Delete "Warehouse"').click()
    await question.getByRole('button', { name: 'Delete' }).click()
    await expect(row(page, 'Warehouse')).toHaveCount(0)
    await expect(button(page, 'Delete "Harbor"')).toBeFocused()
    await expectSavedMaps(page, ['Bridge', 'Harbor'])
})

test('a map that isn’t saving is red, and so is the one with its name', async ({
    page,
    isMobile,
}) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, [HARBOR, WAREHOUSE])
    await openList(page)
    const open = rows(page).first()
    await expect(open).toContainText('Not saved until it has a name')
    await expect(savedWindow(page)).toContainText('2 of 50 saved maps')
    const red = await borderOf(open)
    expect(await borderOf(row(page, 'Warehouse'))).not.toBe(red)
    await page.keyboard.press('Escape')

    await renameMap(page, isMobile, 'warehouse')
    await openList(page)
    await expect(open).toContainText(
        'Not saving: another saved map is named "Warehouse"',
    )
    expect(await borderOf(open)).toBe(red)
    expect(await borderOf(row(page, 'Warehouse'))).toBe(red)
    expect(await borderOf(row(page, 'Harbor'))).not.toBe(red)
})

test('an empty list says how to fill it, also before there’s a map', async ({
    page,
}) => {
    await page.goto('/lancer/map-maker')
    await openList(page)
    await expect(savedWindow(page)).toContainText('0 of 50 saved maps')
    await expect(savedWindow(page)).toContainText(
        'No saved maps yet. Give a map a name and it saves here automatically.',
    )
    await expect(savedWindow(page)).toContainText(
        'Saved in this browser only. Clearing your browsing data deletes them, so download a copy of anything you want to keep.',
    )
    await expect(rows(page)).toHaveCount(0)
    await expect(button(page, 'Save a copy')).toHaveAttribute(
        'aria-disabled',
        'true',
    )
})

test('a saved map that can’t be read says so and can still be downloaded and deleted', async ({
    page,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [
        { name: 'Future', map: { ...UNTITLED, version: 99 } },
    ])
    await openList(page)
    await button(page, 'Open "Future"').click()
    const error = page.getByRole('alertdialog')
    await expect(error).toHaveAccessibleName(
        'That map was saved by a newer version of this page.',
    )
    await error.getByRole('button', { name: 'Close' }).click()
    await expect(
        page.getByRole('application', { name: '12 × 10 hex map' }),
    ).toBeVisible()
    await openList(page)
    const download = page.waitForEvent('download')
    await button(page, 'Download "Future"').click()
    await download
    await button(page, 'Delete "Future"').click()
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Delete' })
        .click()
    await expectSavedMaps(page, ['Bridge'])
})

test('when the browser refuses a copy, the window says so', async ({
    page,
}) => {
    await openMap(page, namedMap('Bridge'))
    await expectSavedMaps(page, ['Bridge'])
    await refuseToStore(page)
    await openList(page)
    await button(page, 'Save a copy').click()
    await expect(savedWindow(page).getByRole('alert')).toHaveText(
        "Your browser couldn't save this map. It's still open, and nothing is lost.",
    )
    await expect(rows(page)).toHaveCount(1)
})
