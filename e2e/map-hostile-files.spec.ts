import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    HOSTILE_MAPS,
    saveWith,
    SCRIPT_NAMES,
} from '../src/features/lancer/map-maker/hostile-maps.fixture'
import { expectNoAxeViolations, openMap, savedMap, tool } from './map-helpers'
import { PAINTED_MAP } from './seed-map'

const NOT_A_MAP = "That file isn't a map from this page."

/** Everything a loaded file must never cause */
async function watchForTrouble(page: Page): Promise<() => Promise<void>> {
    const trouble: string[] = []
    page.on('dialog', (dialog) => {
        trouble.push(`Ran alert: ${dialog.message()}`)
        void dialog.dismiss()
    })
    page.on('pageerror', (error) => trouble.push(`Error: ${error.message}`))
    page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()))
            trouble.push(`Logged: ${message.text()}`)
    })
    page.on('request', (request) => {
        // The page's own code, such as a dialog's, can still arrive
        const { hostname } = new URL(request.url())
        if (hostname !== 'localhost' && hostname !== '')
            trouble.push(`Requested: ${request.url()}`)
    })
    // The longest the page was stuck
    await page.evaluate(() => {
        const longest = { ms: 0 }
        let last = performance.now()
        setInterval(() => {
            const now = performance.now()
            longest.ms = Math.max(longest.ms, now - last)
            document.documentElement.dataset.stuck = String(longest.ms)
            last = now
        }, 10)
    })
    return async () => {
        expect(trouble).toEqual([])
        const stuck = await page.locator('html').getAttribute('data-stuck')
        expect(Number(stuck)).toBeLessThan(2000)
    }
}

async function load(page: Page, text: string | Buffer): Promise<void> {
    await page.locator('input[type=file]').setInputFiles({
        name: 'map.json',
        mimeType: 'application/json',
        buffer: Buffer.from(text),
    })
}

async function expectRefused(page: Page, message = NOT_A_MAP): Promise<void> {
    const error = page.getByRole('alertdialog')
    await expect(error).toHaveAccessibleName(message)
    await page.keyboard.press('Escape')
    await expect(error).toHaveCount(0)
}

const autosave = (page: Page): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem('map-maker-map'))

// The ones a browser could treat differently from the unit tests
const KEY_ONES = [
    'an empty file',
    'a list',
    '__proto__ in the map',
    'constructor in a tile',
    'prototype in an unknown field',
    'a 51 × 51 map',
    'a width too big for a number',
    'a tile at "1.5,0"',
    'height 100',
    'color "red;background:url(https://example.com/x)"',
    'a zone type with a color that loads a picture',
    'a 5,000-character name',
    'a right-to-left override in the map’s name',
    'a zero-width space in a placed zone',
    'two legend types with one ID',
    '30,000 tiles',
    'lists 100,000 deep',
    'objects 100,000 deep',
]

test('hostile files are refused, and the map stays as it was', async ({
    page,
}) => {
    const area = await openMap(page, PAINTED_MAP)
    await expect(area.getByText('2')).toBeVisible()
    const before = await autosave(page)
    const expectNoTrouble = await watchForTrouble(page)
    for (const name of KEY_ONES) {
        const text = HOSTILE_MAPS.find(([title]) => title === name)?.[1]
        if (text === undefined) throw new Error(`No such file: ${name}`)
        await test.step(name, async () => {
            await load(page, text)
            await expectRefused(page)
        })
    }
    await test.step('a picture renamed to .json', async () => {
        await load(page, await readFile('public/icenine_avatar_32px.png'))
        await expectRefused(page)
    })
    await test.step('a 10 MB file', async () => {
        await load(page, Buffer.alloc(10_000_000, ' '))
        await expectRefused(page, 'That file is too large to be a map.')
    })
    await test.step('100,000 tiles', async () => {
        const text = HOSTILE_MAPS.find(([title]) => title === '100,000 tiles')
        await load(page, text?.[1] ?? '')
        await expectRefused(page, 'That file is too large to be a map.')
    })
    await test.step('a newer version', async () => {
        await load(page, saveWith({ version: 9 }))
        await expectRefused(
            page,
            'That map was saved by a newer version of this page.',
        )
    })
    await expectNoTrouble()
    await expect(area.getByText('2')).toBeVisible()
    expect(await autosave(page)).toBe(before)
    await page.reload()
    await expect(area.getByText('2')).toBeVisible()
})

test('names that look like code load as plain text, and export as text', async ({
    page,
    isMobile,
}) => {
    await openMap(page, { ...PAINTED_MAP, tiles: [] })
    const expectNoTrouble = await watchForTrouble(page)
    const color = '#ff8800'
    await load(
        page,
        saveWith({
            name: SCRIPT_NAMES[0],
            tiles: SCRIPT_NAMES.map((name, i) => [
                `${i},0`,
                {
                    color,
                    height: 1 + i,
                    lastNumber: 1 + i,
                    name,
                    object: 1 + i,
                },
            ]),
            zones: SCRIPT_NAMES.map((name, i) => [
                `custom:${color}:${name}`,
                [`${i % 6},${1 + Math.floor(i / 6)}`, `${i % 6},3`],
            ]),
            legend: SCRIPT_NAMES.map((name, i) => ({
                id: `${i}`,
                color,
                height: 1,
                lastNumber: 1,
                name,
                footprint: 1,
                flipped: false,
            })),
            customZoneTypes: SCRIPT_NAMES.map((name, i) => ({
                id: `${i}`,
                name,
                color,
                stampSize: 1,
            })),
        }),
    )
    const area = page.getByRole('application')
    await expect(area.getByText('<SCRIPT>ALERT(1)').first()).toBeAttached()
    if (!isMobile)
        await expect(
            page.getByRole('radio', { name: SCRIPT_NAMES[0] }).first(),
        ).toBeVisible()

    if (isMobile) await page.getByRole('button', { name: 'More' }).click()
    await page
        .getByRole(isMobile ? 'menuitem' : 'button', {
            name: 'Export',
            exact: true,
        })
        .click()
    const dialog = page.getByRole('dialog', { name: 'Export' })
    await dialog.getByRole('radio', { name: 'SVG' }).click()
    await dialog.getByRole('switch', { name: 'Labels' }).click()
    const download = page.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Export SVG' }).click()
    const file = await download
    // Without the characters a file name can't have
    expect(file.suggestedFilename()).toBe(
        'img src=x onerror=alert(1)-hex-6x5.svg',
    )
    const svg = await readFile(await file.path(), 'utf8')
    const inside = await page.evaluate((text) => {
        const parsed = new DOMParser().parseFromString(text, 'image/svg+xml')
        const all = [...parsed.querySelectorAll('*')]
        return {
            tags: [...new Set(all.map((element) => element.tagName))].sort(),
            attributes: [...new Set(all.flatMap((e) => e.getAttributeNames()))],
            // Every address in it: the embedded fonts, and its own clip paths
            addresses: [...text.matchAll(/url\(([^)]{0,16})/g)].map(
                ([, start]) => start,
            ),
            labels: all
                .filter((element) => element.tagName === 'text')
                .map((element) => element.textContent),
        }
    }, svg)
    expect(inside.tags).toEqual(
        ['clipPath', 'defs', 'path', 'rect', 'style', 'svg', 'text'].sort(),
    )
    for (const attribute of inside.attributes)
        expect(attribute).not.toMatch(/^on|href|src|^style$/i)
    for (const address of inside.addresses)
        expect(address).toMatch(/^(data:font\/woff2|#zone-\d+$)/)
    expect(inside.labels).toContain('<SCRIPT>ALERT(1)</SCRIPT>')

    // The exported image runs nothing when it's opened by itself either
    await page.setContent(svg)
    await expectNoTrouble()
})

test('an autosave that isn’t a map is reported until that’s dismissed, and can be downloaded', async ({
    page,
}) => {
    const broken = '{"version":3,"tiles":"oops"}'
    await page.addInitScript((saved) => {
        if (sessionStorage.getItem('seeded')) return
        sessionStorage.setItem('seeded', 'yes')
        localStorage.setItem('map-maker-map', saved)
    }, broken)
    await page.goto('/lancer/map-maker')
    const notice = page.getByText(
        "A saved map couldn't be opened, so it was moved aside in this browser. To try it again, download it and open the file with Load.",
    )
    await expect(notice).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create map' })).toBeVisible()
    await expectNoAxeViolations(page)

    // A reload before anyone has read it
    await page.reload()
    await expect(notice).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download old map' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('map-backup.json')
    expect(await readFile(await file.path(), 'utf8')).toBe(broken)

    // It stays while there's a new map, until it's dismissed
    await page.getByRole('radio', { name: 'Hex' }).click()
    await page.getByRole('button', { name: 'Create map' }).click()
    const map = page.getByRole('application')
    await expect(map).toBeVisible()
    await expect(notice).toBeVisible()
    await expect.poll(() => savedMap(page)).toBeTruthy()
    await page.reload()
    await expect(map).toBeVisible()
    await expect(notice).toBeVisible()
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice).toHaveCount(0)
    await expect(map).toBeFocused()

    await page.reload()
    await expect(map).toBeVisible()
    await expect(notice).toHaveCount(0)
    expect(
        await page.evaluate(() => localStorage.getItem('map-maker-map-backup')),
    ).toBe(broken)
})

test('with 32 zones on the map, only those can be picked', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same chips as on desktop')
    const color = '#ff8800'
    const zoneType = (name: string) => ({ id: name, name, color, stampSize: 1 })
    await openMap(page, {
        ...PAINTED_MAP,
        zones: [
            ['EZ', ['0,0']],
            ...Array.from({ length: 31 }, (_, i) => [
                `custom:${color}:Zone${i}`,
                ['1,1'],
            ]),
        ],
        customZoneTypes: [zoneType('Zone0'), zoneType('Unplaced')],
    })
    const chip = (name: string): Locator => page.getByRole('radio', { name })
    const reason = "The map can't have more than 32 different zones"
    const hover = async (control: Locator): Promise<void> => {
        // Off the last tooltip first. Nothing else opens one while the mouse seems headed for it
        await page.mouse.move(0, 0, { steps: 2 })
        await control.hover()
    }
    for (const name of ['EZ', 'Zone0']) {
        await expect(chip(name)).toHaveAttribute('aria-disabled', 'false')
        await chip(name).click()
        await expect(chip(name)).toBeChecked()
    }
    for (const name of ['OZ', 'Unplaced']) {
        await expect(chip(name)).toHaveAttribute('aria-disabled', 'true')
        await hover(chip(name))
        await expect(chip(name)).toHaveAccessibleDescription(reason)
        await chip(name).click({ force: true })
        await chip(name).press('Enter')
        await expect(chip(name)).not.toBeChecked()
    }
    await expect(chip('Zone0')).toBeChecked()

    // A new zone couldn't be placed either
    const brushCount = await page.getByRole('radio').count()
    const addZone = page.getByRole('button', { name: 'Add custom zone' })
    await expect(addZone).toHaveAttribute('aria-disabled', 'true')
    await hover(addZone)
    await expect(addZone).toHaveAccessibleDescription(reason)
    await addZone.click({ force: true })
    await addZone.press('Enter')
    await expect(page.getByRole('radio')).toHaveCount(brushCount)
    await expect(chip('Zone0')).toBeChecked()

    // Taking one off the map makes room again
    await chip('EZ').click()
    await tool(page, 'Erase').click()
    const map = page.getByRole('application')
    for (let i = 0; i < 6; i++) {
        await map.press('ArrowLeft')
        await map.press('ArrowUp')
    }
    await map.press('Enter')
    await expect(chip('OZ')).toHaveAttribute('aria-disabled', 'false')
    await expect(addZone).toHaveAttribute('aria-disabled', 'false')
})

test('invisible characters never get into a typed name', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same field as on desktop')
    const type = { id: 'a', color: '#ff8800', height: 1, footprint: 1 }
    await openMap(page, {
        ...PAINTED_MAP,
        legend: [{ ...type, flipped: false }],
    })
    await page.getByRole('radio', { name: 'Size 1' }).click()
    await page
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill('Ha\u202eb\u200b 👩\u200d👧')
    await page.keyboard.press('Enter')
    await expect
        .poll(async () => JSON.parse((await autosave(page)) ?? '').legend[0])
        .toMatchObject({ name: 'Hab 👩\u200d👧' })
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Hab' })).toBeVisible()
})

test('Add type and Add custom zone lock at the most a map can have', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same buttons as on desktop')
    await openMap(page, {
        ...PAINTED_MAP,
        legend: Array.from({ length: 99 }, (_, i) => ({
            id: `${i}`,
            color: '#ff8800',
            height: 1,
            footprint: 1,
            flipped: false,
        })),
        customZoneTypes: Array.from({ length: 23 }, (_, i) => ({
            id: `${i}`,
            name: `Zone ${i}`,
            color: '#ff8800',
            stampSize: 1,
        })),
    })
    for (const [name, reason] of [
        ['Add type', "There can't be more than 100 object types"],
        ['Add custom zone', "There can't be more than 24 custom zones"],
    ]) {
        const add = page.getByRole('button', { name })
        await expect(add).toHaveAttribute('aria-disabled', 'false')
        await add.press('Enter')
        await expect(add).toHaveAttribute('aria-disabled', 'true')
        // The panel scrolling to the new type closes tooltips, so come back until that's over
        await expect(async () => {
            await add.blur()
            await add.focus()
            await expect(add).toHaveAccessibleDescription(reason, {
                timeout: 500,
            })
        }).toPass()
    }
})
