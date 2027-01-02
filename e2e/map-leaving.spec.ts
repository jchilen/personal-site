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
const WAREHOUSE = { name: 'Warehouse', map: UNTITLED }
const FILE = 'e2e/fixtures/square-map.json'
const TAKEN =
    'Another saved map is named "Warehouse". This one will not save automatically until it has a unique name.'

const question = (page: Page): Locator => page.getByRole('alertdialog')
const button = (page: Page, name: string): Locator =>
    question(page).getByRole('button', { name, exact: true })
const field = (page: Page): Locator =>
    question(page).getByRole('textbox', { name: 'Name' })
const newMapForm = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'New map' })
const map = (page: Page, name: string): Locator =>
    page.getByRole('application', { name })

async function upload(page: Page): Promise<void> {
    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Upload')
    await (await picker).setFiles(FILE)
}

async function openSaved(page: Page, name: string): Promise<void> {
    await pickMapAction(page, 'Saved maps…')
    await page.getByRole('button', { name: `Open "${name}"` }).click()
}

async function expectLocked(page: Page, reason: string): Promise<void> {
    const save = button(page, 'Save and continue')
    await expect(save).toHaveAttribute('aria-disabled', 'true')
    await button(page, 'Discard').focus()
    await page.keyboard.press('Tab')
    await expect(save).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveText(reason)
    await save.press('Enter')
    await expect(question(page)).toBeVisible()
}

test('an untitled map asks before it’s replaced, and Stay keeps it', async ({
    page,
}) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, [WAREHOUSE])
    for (const leave of [
        () => pickMapAction(page, 'New map'),
        () => openSaved(page, 'Warehouse'),
        () => upload(page),
    ]) {
        await leave()
        await expect(question(page)).toHaveAccessibleName(
            '"Untitled map" isn\'t saved.',
        )
        await expect(question(page)).toHaveAccessibleDescription(
            'Give it a name to keep it in Saved maps.',
        )
        await expect(field(page)).toBeFocused()
        await expect(field(page)).toHaveValue('Untitled map')
        await expect(question(page).getByRole('alert')).toHaveCount(0)
        expect(
            await field(page).evaluate((input) =>
                input instanceof HTMLInputElement
                    ? [input.selectionStart, input.selectionEnd]
                    : null,
            ),
        ).toEqual([0, 12])
        await button(page, 'Stay').click()
        await expect(question(page)).toHaveCount(0)
        await expect(map(page, '12 × 10 hex map')).toBeVisible()
    }
    await expectSavedMaps(page, ['Warehouse'])
})

test('an untitled map with nothing on it doesn’t ask', async ({ page }) => {
    await openMap(page, { ...UNTITLED, tiles: [] })
    await upload(page)
    await expect(map(page, '8 × 4 square map')).toBeVisible()
    await expect(question(page)).toHaveCount(0)
})

test('Save and continue needs a new name, then saves and goes on', async ({
    page,
}) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, [WAREHOUSE])
    await pickMapAction(page, 'New map')
    await expectLocked(page, 'Give it a name first')
    await field(page).fill('   ')
    await expectLocked(page, 'Give it a name first')
    await field(page).fill('warehouse')
    await expect(question(page).getByRole('alert')).toHaveText(TAKEN)
    await expect(field(page)).toHaveAccessibleDescription(TAKEN)
    await expectLocked(page, 'Another saved map has this name')
    await expectNoAxeViolations(page)
    await field(page).press('Enter')
    await expect(question(page)).toBeVisible()

    await field(page).fill('Warehouse 2')
    await expect(question(page).getByRole('alert')).toHaveCount(0)
    await field(page).press('Enter')
    await expect(newMapForm(page)).toBeVisible()
    await expectSavedMaps(page, ['Warehouse', 'Warehouse 2'])
    expect(
        JSON.parse((await savedMaps(page))['Warehouse 2']).tiles,
    ).toHaveLength(2)

    // Backing out of the form leaves the map open, under its new name
    await page.keyboard.press('Escape')
    await pickMapAction(page, 'Saved maps…')
    await expect(page.getByRole('listitem').first()).toContainText(
        'Warehouse 2Open now',
    )
})

test('Save and continue goes on to a saved map, or a file', async ({
    page,
}) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, [
        { name: 'Harbor', map: { ...UNTITLED, tiles: [] } },
    ])
    await openSaved(page, 'Harbor')
    await field(page).fill('Bridge')
    await button(page, 'Save and continue').click()
    await expect(map(page, '12 × 10 hex map')).toBeFocused()
    await expectSavedMaps(page, ['Bridge', 'Harbor'])

    // Harbor is saving, so there’s nothing to ask
    await upload(page)
    await expect(map(page, '8 × 4 square map')).toBeVisible()
    await expect(question(page)).toHaveCount(0)
})

test('a map with a taken name asks for a unique one', async ({
    page,
    isMobile,
}) => {
    await openMap(page, namedMap('Bridge'))
    await seedSavedMaps(page, [WAREHOUSE])
    await expectSavedMaps(page, ['Bridge', 'Warehouse'])
    await renameMap(page, isMobile, 'Warehouse')
    await upload(page)
    await expect(question(page)).toHaveAccessibleName("This map isn't saving.")
    await expect(question(page)).toHaveAccessibleDescription(
        'Give it a unique name to keep it in Saved maps.',
    )
    await expect(field(page)).toHaveValue('Warehouse')
    await expect(question(page).getByRole('alert')).toHaveText(TAKEN)
    await expect(field(page)).toHaveAccessibleDescription(TAKEN)
    await expectNoAxeViolations(page)
    await expectLocked(page, 'Another saved map has this name')
    await field(page).fill('Pier')
    await button(page, 'Save and continue').click()
    await expect(map(page, '8 × 4 square map')).toBeVisible()
    await expectSavedMaps(page, ['Pier', 'Warehouse'])
})

test('Discard goes on without saving', async ({ page }) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, [WAREHOUSE])
    await upload(page)
    await field(page).fill('Bridge')
    await button(page, 'Discard').click()
    await expect(map(page, '8 × 4 square map')).toBeVisible()
    await expectSavedMaps(page, ['Warehouse'])
})

test('with 50 saved maps, it says to delete one', async ({ page }) => {
    await openMap(page, UNTITLED)
    await seedSavedMaps(page, fullList(UNTITLED))
    await upload(page)
    const full = 'You have 50 saved maps. Delete one to make room.'
    await expect(question(page)).toHaveAccessibleDescription(full)
    await expect(field(page)).toHaveCount(0)
    await expect(button(page, 'Stay')).toBeFocused()
    await expectLocked(page, full)
})

test('if the browser refuses, the map stays until it’s discarded', async ({
    page,
    isMobile,
}) => {
    await openMap(page, UNTITLED)
    await refuseToStore(page)
    await upload(page)
    await field(page).fill('Bridge')
    await button(page, 'Save and continue').click()
    await expect(question(page).getByRole('alert')).toHaveText(
        "Your browser couldn't save this map. It's still open, and nothing is lost.",
    )
    await button(page, 'Stay').click()

    await renameMap(page, isMobile, 'Bridge')
    await upload(page)
    await expect(question(page)).toHaveAccessibleDescription(
        "Your browser couldn't store it. Download it to keep a copy.",
    )
    await button(page, 'Discard').click()
    await expect(map(page, '8 × 4 square map')).toBeVisible()
})
