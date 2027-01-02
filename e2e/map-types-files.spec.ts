import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    HOSTILE_TYPES,
    VALID_OBJECT_TYPES,
    VALID_SAVE,
    VALID_ZONE_TYPES,
} from '../src/features/lancer/map-maker/hostile-maps.fixture'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectTiles,
    hexSpot,
    openMap,
    pickMapAction,
    ROWS,
    savedMap,
} from './map-helpers'

type Kind = 'object types' | 'custom zones'

const HAB = {
    color: '#e66e6a80',
    height: 'infinite',
    lastNumber: 4,
    name: 'Hab block',
    footprint: 2,
}
const CRATES = {
    color: '#137ece',
    height: 1,
    lastNumber: 1,
    name: 'Crates',
    footprint: 1,
}
const FIRE = { name: 'Fire', color: '#ff880033', stampSize: 3 }

const mapWith = (changes: Record<string, unknown>): object => ({
    version: 5,
    name: 'Frontiers',
    grid: { kind: 'hex', cols: 6, rows: 5 },
    tiles: [],
    zones: [],
    legend: [{ id: 'a', ...CRATES }],
    customZoneTypes: [],
    zoneStampSizes: {},
    ...changes,
})

const downuploadButton = (page: Page, kind: Kind): Locator =>
    page.getByRole('button', { name: `Download ${kind}` })
const uploadButton = (page: Page, kind: Kind): Locator =>
    page.getByRole('button', { name: `Upload ${kind}` })

/** On a phone, the buttons are in the drawer, in a tab for each kind */
async function openList(
    page: Page,
    kind: Kind,
    isMobile: boolean,
): Promise<void> {
    if (!isMobile) return
    const drawer = page.getByRole('dialog', { name: 'Brush and selection' })
    if (!(await drawer.isVisible()))
        await page.getByRole('button', { name: /Objects$/ }).click()
    await page
        .getByRole('tab', {
            name: kind === 'object types' ? 'Objects' : 'Zones',
        })
        .click()
}

async function pickFileWith(
    page: Page,
    open: () => Promise<void>,
    content: object | string,
): Promise<void> {
    const chooser = page.waitForEvent('filechooser')
    await open()
    await (
        await chooser
    ).setFiles({
        name: 'types.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
            typeof content === 'string' ? content : JSON.stringify(content),
        ),
    })
}

async function save(
    page: Page,
    kind: Kind,
): Promise<{ name: string; text: string }> {
    const download = page.waitForEvent('download')
    await downuploadButton(page, kind).click()
    const file = await download
    return {
        name: file.suggestedFilename(),
        text: await readFile(await file.path(), 'utf8'),
    }
}

const load = (page: Page, kind: Kind, content: object | string) =>
    pickFileWith(page, () => uploadButton(page, kind).click(), content)

async function expectRefused(page: Page, message: string): Promise<void> {
    const error = page.getByRole('alertdialog')
    await expect(error).toHaveAccessibleName(message)
    // On a phone it opens over the drawer, which still takes Escape until the message can be clicked.
    // A trial click waits for that without clicking
    await error.getByRole('button', { name: 'Close' }).click({ trial: true })
    await page.keyboard.press('Escape')
    await expect(error).toHaveCount(0)
}

const notice = (page: Page): Locator => page.getByRole('alert')

test('object types go from one map to another, and doubles are skipped', async ({
    page,
    isMobile,
}) => {
    await openMap(
        page,
        mapWith({
            legend: [
                { id: 'a', ...CRATES },
                { id: 'b', ...HAB },
            ],
            customZoneTypes: [{ id: 'z', ...FIRE }],
        }),
    )
    await openList(page, 'object types', isMobile)
    const { name, text } = await save(page, 'object types')
    expect(name).toBe('Frontiers-object-types.json')
    expect(JSON.parse(text)).toEqual({
        kind: 'object-types',
        version: 4,
        types: [CRATES, HAB],
    })

    await page.getByRole('radio', { name: 'Hab block' }).press('Delete')
    await expect(brush(page, 'Hab block')).toHaveCount(0)
    await load(page, 'object types', text)
    await expect(notice(page)).toHaveText(
        'Added 1 object type. 1 was already here.',
    )
    await expect(notice(page)).toBeInViewport({ ratio: 1 })
    await expect(brush(page, 'Hab block')).toBeVisible()
    await expect
        .poll(async () => (await savedMap(page)).legend)
        .toEqual([
            { id: 'a', ...CRATES },
            { id: expect.any(String), ...HAB },
        ])
    // The zones and the map have nothing to do with it
    expect((await savedMap(page)).customZoneTypes).toHaveLength(1)
    await expectNoAxeViolations(page)

    await load(page, 'object types', text)
    await expect(notice(page)).toHaveText(
        'No new object types. 2 were already here.',
    )
    await page.getByRole('button', { name: 'Dismiss' }).press('Enter')
    await expect(notice(page)).toHaveCount(0)
    await expect(uploadButton(page, 'object types')).toBeFocused()
})

test('a flipped type from an old file stamps the normal way', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same file as on desktop')
    const area = await openMap(
        page,
        mapWith({ grid: { kind: 'hex', cols: COLS, rows: ROWS } }),
    )
    await load(page, 'object types', {
        kind: 'object-types',
        version: 1,
        types: [{ ...HAB, flipped: true }],
    })
    await expect(notice(page)).toHaveText('Added 1 object type.')
    await brush(page, 'Hab block').click()
    await page.mouse.click(...(await hexSpot(area, 5, 5)))
    // One hex on top, and two below it
    await expectTiles(page, 'Hab block', ['5,5', '5,6', '6,6'])
})

test('custom zones can be saved once there are some, and come from a map file too', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    await openList(page, 'custom zones', isMobile)
    const locked = downuploadButton(page, 'custom zones')
    await expect(locked).toHaveAttribute('aria-disabled', 'true')
    if (!isMobile) {
        await locked.hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'No custom zones to download',
        )
    }

    // Only its zone. Its map and object types stay in the file
    await load(page, 'custom zones', VALID_SAVE)
    await expect(notice(page)).toHaveText('Added 1 custom zone.')
    await expect(brush(page, 'Fire')).toBeVisible()
    await expect
        .poll(async () => (await savedMap(page)).customZoneTypes)
        .toEqual([{ id: expect.any(String), ...VALID_ZONE_TYPES.types[0] }])
    const { tiles, legend } = await savedMap(page)
    expect([tiles, legend]).toEqual([[], [{ id: 'a', ...CRATES }]])

    await expect(locked).toHaveAttribute('aria-disabled', 'false')
    const { name, text } = await save(page, 'custom zones')
    expect(name).toBe('Frontiers-zones.json')
    expect(JSON.parse(text)).toEqual(VALID_ZONE_TYPES)
})

test('zones past the limit are left out, and it says how many', async ({
    page,
    isMobile,
}) => {
    const zones = (count: number, name: string) =>
        Array.from({ length: count }, (_, i) => ({
            ...FIRE,
            name: `${name} ${i}`,
        }))
    await openMap(
        page,
        mapWith({
            customZoneTypes: zones(23, 'Old').map((zone, i) => ({
                id: `z${i}`,
                ...zone,
            })),
        }),
    )
    await openList(page, 'custom zones', isMobile)
    await load(page, 'custom zones', {
        ...VALID_ZONE_TYPES,
        types: [...zones(2, 'Old'), ...zones(3, 'New')],
    })
    await expect(notice(page)).toHaveText(
        "Added 1 custom zone. 2 were already here. 2 were skipped, since there can't be more than 24 custom zones.",
    )
    await expect(brush(page, 'New 0')).toBeVisible()
    await expect(brush(page, 'New 1')).toHaveCount(0)
    await expect
        .poll(async () => (await savedMap(page)).customZoneTypes.length)
        .toBe(24)
})

test('a file for something else says what it is and where it goes', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    const objects =
        'That file only has object types. Upload them with the icon next to Objects.'
    const zones =
        'That file only has custom zones. Upload them with the icon next to Zones.'
    const mainUpload = async (): Promise<void> => pickMapAction(page, 'Upload')
    await pickFileWith(page, mainUpload, VALID_OBJECT_TYPES)
    await expectRefused(page, objects)
    await pickFileWith(page, mainUpload, VALID_ZONE_TYPES)
    await expectRefused(page, zones)

    await openList(page, 'object types', isMobile)
    await load(page, 'object types', VALID_ZONE_TYPES)
    await expectRefused(page, zones)
    await expect(uploadButton(page, 'object types')).toBeFocused()
    await openList(page, 'custom zones', isMobile)
    await load(page, 'custom zones', VALID_OBJECT_TYPES)
    await expectRefused(page, objects)
    await expect(notice(page)).toHaveCount(0)

    // The main Load still takes a whole map afterwards
    if (isMobile) await page.getByRole('button', { name: 'Close' }).click()
    await pickFileWith(page, mainUpload, VALID_SAVE)
    await expect
        .poll(async () => (await savedMap(page)).tiles.length)
        .toBe(VALID_SAVE.tiles.length)
})

test('with no map yet, it says to make one first', async ({ page }) => {
    await page.goto('/lancer/map-maker')
    await pickFileWith(
        page,
        () => page.getByRole('button', { name: /load/i }).last().click(),
        VALID_OBJECT_TYPES,
    )
    await expectRefused(
        page,
        'That file only has object types. Make a map first, then upload them with the icon next to Objects.',
    )
})

test('hostile files are refused, and nothing is added', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}))
    const trouble: string[] = []
    page.on('pageerror', (error) => trouble.push(error.message))
    page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()))
            trouble.push(message.text())
    })
    const before = await savedMap(page)
    for (const kind of ['object types', 'custom zones'] as const) {
        await openList(page, kind, isMobile)
        for (const what of [
            '__proto__ in a type',
            'a color that loads a picture',
            'a right-to-left override in a name',
            'an unknown field 5,000 deep',
            kind === 'object types' ? '101 types' : '25 types',
        ]) {
            const file = HOSTILE_TYPES.find(
                ([title]) => title === `${kind}: ${what}`,
            )
            if (!file) throw new Error(`No such file: ${kind}: ${what}`)
            await load(page, kind, file[1])
            await expectRefused(
                page,
                `That file doesn't have ${kind} from this page.`,
            )
        }
        await load(page, kind, ' '.repeat(3_000_000))
        await expectRefused(
            page,
            'That file is too large to be from this page.',
        )
    }
    await expect(notice(page)).toHaveCount(0)
    expect(await savedMap(page)).toEqual(before)
    expect(trouble).toEqual([])
})
