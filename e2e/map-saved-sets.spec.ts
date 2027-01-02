import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { brush, expectNoAxeViolations, openMap } from './map-helpers'
import { refuseToStore } from './saved-maps'
import { namedMap } from './seed-map'

type Kind = 'object types' | 'custom zones'

const CRATES = {
    id: 'a',
    name: 'Crates',
    color: '#137ece',
    height: 1,
    lastNumber: 1,
    footprint: 1,
}
const WALL = {
    id: 'b',
    name: 'Wall',
    color: '#e66e6a',
    height: 2,
    lastNumber: 2,
    footprint: 3,
}
const FIRE = { id: 'z', name: 'Fire', color: '#ff88001a', stampSize: 1 }

const mapWith = (changes: object): object => ({
    ...namedMap('Bridge'),
    legend: [CRATES, WALL],
    customZoneTypes: [FIRE],
    ...changes,
})

const savedWindow = (page: Page): Locator =>
    page.getByRole('dialog', { name: /^Saved / })
const rows = (page: Page): Locator => savedWindow(page).getByRole('listitem')
const field = (page: Page): Locator =>
    savedWindow(page).getByRole('textbox', { name: /^Save current / })
const button = (page: Page, name: string | RegExp): Locator =>
    page.getByRole('button', { name, exact: true })
const question = (page: Page, name: string): Locator =>
    page.getByRole('alertdialog', { name })

/** On a phone, the buttons are in the drawer, in a tab for each kind */
async function openSets(
    page: Page,
    isMobile: boolean,
    kind: Kind = 'object types',
): Promise<void> {
    if (isMobile) {
        const drawer = page.getByRole('dialog', { name: 'Brush and selection' })
        if (!(await drawer.isVisible()))
            await button(page, /(Objects|Zones)$/).click()
        await page
            .getByRole('tab', {
                name: kind === 'object types' ? 'Objects' : 'Zones',
            })
            .click()
    }
    await button(page, `Saved ${kind}`).click()
    await expect(
        page.getByRole('dialog', { name: `Saved ${kind}` }),
    ).toBeVisible()
}

async function saveAs(page: Page, name: string): Promise<void> {
    await field(page).fill(name)
    await field(page).press('Enter')
    await expect(field(page)).toHaveValue('')
}

/** Fills the database, which the page has to have made */
async function seedSets(page: Page, count: number): Promise<void> {
    await page.evaluate(
        ([total, type]) =>
            new Promise<void>((resolve, reject) => {
                const request = indexedDB.open('map-maker')
                request.onerror = () => reject(request.error)
                request.onsuccess = () => {
                    const transaction = request.result.transaction(
                        'objectTypes',
                        'readwrite',
                    )
                    for (let i = 1; i <= total; i++)
                        transaction.objectStore('objectTypes').put({
                            id: `${i}`,
                            name: `Set ${i}`,
                            savedAt: i,
                            text: JSON.stringify({
                                kind: 'object-types',
                                version: 4,
                                types: [type],
                            }),
                        })
                    transaction.oncomplete = () => {
                        request.result.close()
                        resolve()
                    }
                }
            }),
        [count, WALL] as const,
    )
}

test('saves the object types under a name, and keeps them after a reload', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await expect(savedWindow(page)).toContainText('0 of 50')
    await expect(field(page)).toHaveAccessibleName(
        'Save current object types as',
    )
    await saveAs(page, 'Urban cover')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page)).toContainText('2 types, saved today')
    await expect(rows(page).getByTestId('shape-icon')).toHaveCount(2)
    await expect(savedWindow(page)).toContainText('1 of 50')
    await expectNoAxeViolations(page)

    await page.reload()
    await openSets(page, isMobile)
    await expect(
        page.getByRole('textbox', { name: 'Name of "Urban cover"' }),
    ).toHaveValue('Urban cover')
})

test('an empty window ends right below the count', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    const count = savedWindow(page).getByText('0 of 50')
    await expect(count).toBeVisible()
    // Only the window's own padding is left
    const space = await count.evaluate((line: HTMLElement) => {
        const end = line.closest('[role=dialog]')
        if (!(end instanceof HTMLElement) || line.offsetParent !== end)
            return null
        const padding = parseFloat(getComputedStyle(end).paddingBottom)
        // Unlike its place on the screen, this stays the same while the window zooms in
        return end.clientHeight - padding - line.offsetTop - line.offsetHeight
    })
    expect(space).toBe(0)
})

test('Save is locked without a name or types', async ({ page, isMobile }) => {
    await openMap(page, mapWith({ customZoneTypes: [] }))
    await openSets(page, isMobile)
    const save = button(page, 'Save')
    const expectReason = async (reason: string): Promise<void> => {
        await expect(save).toHaveAttribute('aria-disabled', 'true')
        await field(page).focus()
        await page.keyboard.press('Tab')
        await expect(save).toBeFocused()
        await expect(page.getByRole('tooltip')).toHaveText(reason)
        await save.press('Enter')
        await expect(rows(page)).toHaveCount(0)
    }
    await expectReason('Give it a name first')
    await field(page).fill('   ')
    await expectReason('Give it a name first')
    await page.keyboard.press('Escape')
    if ((await savedWindow(page).count()) > 0)
        await page.keyboard.press('Escape')
    await expect(savedWindow(page)).toHaveCount(0)
    await openSets(page, isMobile, 'custom zones')
    await field(page).fill('Hazards')
    await expectReason('No custom zones to save')
})

test('a taken name asks before replacing that set', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await saveAs(page, 'Urban cover')
    await page.keyboard.press('Escape')
    await expect(savedWindow(page)).toHaveCount(0)
    await brush(page, 'Wall').click()
    await brush(page, 'Wall').press('Delete')
    await openSets(page, isMobile)

    await field(page).fill('urban COVER')
    await button(page, 'Save').click()
    const replace = question(page, 'Replace "Urban cover"?')
    await replace.getByRole('button', { name: 'Cancel' }).click()
    await expect(rows(page)).toContainText('2 types')
    await expect(field(page)).toBeFocused()

    await field(page).press('Enter')
    await replace.getByRole('button', { name: 'Replace' }).click()
    await expect(rows(page)).toContainText('1 type, saved today')
    await expect(rows(page)).toHaveCount(1)
    await expect(
        page.getByRole('textbox', { name: 'Name of "urban COVER"' }),
    ).toBeVisible()
})

test('Add skips types that match, numbers a taken name, and undoes in one step', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await saveAs(page, 'Urban cover')
    await page.keyboard.press('Escape')
    await expect(savedWindow(page)).toHaveCount(0)

    // Crates stays the same. Wall is another color now
    await brush(page, 'Wall').click()
    if (isMobile) await page.getByRole('tab', { name: 'Selected' }).click()
    await button(page, /, color$/).click()
    const hex = page.getByRole('textbox', { name: 'Hex' })
    await hex.fill('#bbea7a')
    await hex.press('Enter')
    await page.keyboard.press('Escape')
    await expect(hex).toHaveCount(0)

    await openSets(page, isMobile)
    await button(page, 'Add "Urban cover"').click()
    await expect(savedWindow(page)).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveText(
        'Added 1 object type. 1 was already here.',
    )
    const objects = page
        .getByRole('radiogroup', { name: 'Objects' })
        .or(page.getByRole('group', { name: 'Objects', exact: true }))
        .getByRole('radio')
    await expect(objects).toContainText(['Crates', 'Wall', 'Wall 2'])
    await expect(button(page, 'Saved object types')).toBeFocused()

    if (isMobile) await button(page, 'Close').click()
    await button(page, 'Undo').click()
    if (isMobile) await button(page, /(Objects|Zones)$/).click()
    await expect(objects).toHaveCount(2)
})

test('renames in place, but not to a name that’s taken', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await saveAs(page, 'Urban cover')
    await saveAs(page, 'Forest')
    await button(page, 'Rename Forest').click()
    const name = page.getByRole('textbox', { name: 'Name of "Forest"' })
    await expect(name).toBeFocused()
    await name.fill('Jungle')
    // Only the typing goes, not the window
    await page.keyboard.press('Escape')
    await expect(name).toHaveValue('Forest')

    await name.fill('urban cover')
    await name.press('Enter')
    await expect(savedWindow(page).getByRole('alert')).toHaveText(
        'Another saved set is named "Urban cover".',
    )
    await expect(name).toHaveValue('Forest')

    await name.fill('Jungle')
    await name.press('Enter')
    await expect(
        page.getByRole('textbox', { name: 'Name of "Jungle"' }),
    ).toBeVisible()
    await expect(savedWindow(page).getByRole('alert')).toHaveCount(0)
    await expect(rows(page)).toHaveCount(2)
})

test('downloads a set under its name, and deleting asks first', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await saveAs(page, 'Urban cover')
    const download = page.waitForEvent('download')
    await button(page, 'Download "Urban cover"').click()
    const file = await download
    expect(file.suggestedFilename()).toBe('Urban cover-object-types.json')
    const content = JSON.parse(await readFile(await file.path(), 'utf8'))
    expect(content).toMatchObject({
        kind: 'object-types',
        types: [{ name: 'Crates' }, { name: 'Wall' }],
    })

    await button(page, 'Delete "Urban cover"').click()
    const ask = question(page, 'Delete "Urban cover"?')
    await expect(ask).toHaveAccessibleDescription("This can't be undone.")
    await ask.getByRole('button', { name: 'Delete' }).click()
    await expect(rows(page)).toHaveCount(0)
    await expect(field(page)).toBeFocused()
    await expect(savedWindow(page)).toContainText('0 of 50')
})

test('at 50 sets, Save only replaces, and deleting one makes room', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await saveAs(page, 'Extra')
    await button(page, 'Delete "Extra"').click()
    await question(page, 'Delete "Extra"?')
        .getByRole('button', { name: 'Delete' })
        .click()
    await expect(rows(page)).toHaveCount(0)
    await seedSets(page, 50)
    await page.reload()
    await openSets(page, isMobile)
    await expect(savedWindow(page)).toContainText('50 of 50')
    await field(page).fill('One more')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('tooltip')).toHaveText(
        'You have 50 saved sets. Delete one to make room.',
    )
    await page.keyboard.press('Enter')
    await expect(rows(page)).toHaveCount(50)

    await field(page).fill('set 7')
    await expect(button(page, 'Save')).toHaveAttribute('aria-disabled', 'false')
    await field(page).press('Enter')
    await question(page, 'Replace "Set 7"?')
        .getByRole('button', { name: 'Replace' })
        .click()
    await expect(field(page)).toHaveValue('')
    await expect(rows(page)).toHaveCount(50)
    // Newest first
    await expect(rows(page).first()).toContainText('2 types')

    await field(page).fill('One more')
    await expect(button(page, 'Save')).toHaveAttribute('aria-disabled', 'true')
    await button(page, 'Delete "Set 50"').click()
    await question(page, 'Delete "Set 50"?')
        .getByRole('button', { name: 'Delete' })
        .click()
    await expect(button(page, 'Delete "Set 49"')).toBeFocused()
    await expect(button(page, 'Save')).toHaveAttribute('aria-disabled', 'false')
})

test('custom zones have sets of their own', async ({ page, isMobile }) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile, 'custom zones')
    await saveAs(page, 'Hazards')
    await expect(rows(page)).toContainText('1 zone, saved today')
    await expect(rows(page).getByText('Fire', { exact: true })).toBeVisible()
    await expectNoAxeViolations(page)
    const download = page.waitForEvent('download')
    await button(page, 'Download "Hazards"').click()
    expect((await download).suggestedFilename()).toBe('Hazards-zones.json')

    await button(page, 'Add "Hazards"').click()
    await expect(page.getByRole('alert')).toHaveText(
        'No new custom zones. 1 was already here.',
    )
    await openSets(page, isMobile)
    await expect(rows(page)).toHaveCount(0)
})

test('when the browser refuses a set, the window says so', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openSets(page, isMobile)
    await refuseToStore(page)
    await field(page).fill('Urban cover')
    await field(page).press('Enter')
    await expect(savedWindow(page).getByRole('alert')).toHaveText(
        "Your browser couldn't save these object types. They're still in Objects, and nothing is lost.",
    )
    await expect(field(page)).toHaveValue('Urban cover')
    await expect(rows(page)).toHaveCount(0)
})
