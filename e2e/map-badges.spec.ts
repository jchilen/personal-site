import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    openMap,
    pickMapAction,
    ROWS,
    spot,
    tool,
} from './map-helpers'

const HAB = { color: '#e66e6a', height: 2, lastNumber: 2, name: 'Hab block' }
const PIT = { color: '#137ece', height: -99, lastNumber: -99, name: 'Pit' }

function mapOf(kind: 'hex' | 'square') {
    return {
        version: 4,
        name: '',
        grid: { kind, cols: COLS, rows: ROWS },
        tiles: [
            ['1,1', HAB],
            ['2,1', HAB],
        ],
        zones: [['EZ', ['8,6']]],
        legend: [
            { id: 'a', ...HAB, footprint: 1, flipped: false },
            { id: 'b', ...PIT, footprint: 1, flipped: false },
        ],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

const CORNERS = { hex: 6, square: 4 }
type Kind = keyof typeof CORNERS

/**
 * Checks the shape of the tiles in every badge inside, which is only a picture, so it has no role or name.
 * Objects show their footprint, where each tile is a line from corner to corner
 */
async function expectBadges(
    inside: Locator,
    kind: Kind,
    count = 1,
): Promise<void> {
    await expect
        .poll(() =>
            inside
                .locator(
                    'svg[viewBox$="30"], svg[viewBox$="33"], [data-testid="shape-icon"]',
                )
                .evaluateAll((badges) =>
                    badges.map(
                        (badge) =>
                            badge.querySelector('polygon')?.points
                                .numberOfItems ??
                            badge
                                .querySelector('path')
                                ?.getAttribute('d')
                                ?.split('Z')[0]
                                .split('L').length,
                    ),
                ),
        )
        .toEqual(Array(count).fill(CORNERS[kind]))
}

const objects = (page: Page): Locator =>
    page.getByRole('radiogroup', { name: 'Objects' })

test.describe('in the desktop layout', () => {
    test.skip(({ isMobile }) => isMobile)

    // The panel's part with its title, and not the pictures of footprints under it
    const title = (page: Page): Locator =>
        page
            .getByRole('textbox', { name: 'Name', exact: true })
            .or(page.getByRole('heading', { level: 3 }))
            .locator('xpath=ancestor::div[contains(@class,"gap-3")][1]')

    for (const kind of ['square', 'hex'] as const) {
        test(`every badge on a ${kind} map is a ${kind}`, async ({ page }) => {
            await openMap(page, mapOf(kind))
            await expectBadges(objects(page), kind, 2)
            await brush(page, 'Pit').click()
            await expectBadges(title(page), kind)
            await brush(page, 'EZ').click()
            await expectBadges(title(page), kind)
        })
    }

    test('things selected on a square map have square badges', async ({
        page,
    }) => {
        const area = await openMap(page, mapOf('square'))
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 1, 1)))
        await expect(page.getByText('Placed object')).toBeVisible()
        await expectBadges(title(page), 'square')
        await page.mouse.dblclick(...(await spot(area, 2, 1)))
        await expect(
            page.getByRole('heading', { name: '1 tile selected' }),
        ).toBeVisible()
        await expectBadges(title(page), 'square')
        await page.mouse.click(...(await spot(area, 8, 6)))
        await expect(
            page.getByRole('heading', { name: 'Extraction Zone' }),
        ).toBeVisible()
        await expectBadges(title(page), 'square')
    })

    test('a new or loaded map changes them right away', async ({ page }) => {
        await openMap(page, mapOf('hex'))
        await expectBadges(objects(page), 'hex', 2)
        await pickMapAction(page, 'New map')
        await page.getByRole('button', { name: 'Discard' }).click()
        await page.getByRole('radio', { name: 'Square' }).click()
        await page.getByRole('button', { name: 'Create map' }).click()
        await expectBadges(objects(page), 'square', 2)
        await expectBadges(title(page), 'square')

        const picker = page.waitForEvent('filechooser')
        await pickMapAction(page, 'Upload')
        await (
            await picker
        ).setFiles({
            name: 'map.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(mapOf('hex'))),
        })
        await expectBadges(objects(page), 'hex', 2)
        await expectBadges(title(page), 'hex')
    })
})

test.describe('in the phone layout', () => {
    test.beforeEach(async ({ page, isMobile }) => {
        if (!isMobile) await page.setViewportSize({ width: 375, height: 667 })
    })

    for (const kind of ['square', 'hex'] as const) {
        test(`the bar and the drawer have ${kind} badges on a ${kind} map`, async ({
            page,
        }) => {
            const area = await openMap(page, mapOf(kind))
            const bar = (name: string): Locator =>
                page.getByRole('button', { name, exact: true })
            await expectBadges(bar('Hab block Objects'), kind)
            await bar('Hab block Objects').click()
            await expectBadges(objects(page), kind, 2)
            await brush(page, 'Pit').click()
            await page.getByRole('tab', { name: 'Zones' }).click()
            await brush(page, 'EZ').click()
            await page
                .getByRole('button', { name: 'Close', exact: true })
                .click()
            await expectBadges(bar('Extraction Zone Zones'), kind)
            if (kind === 'hex') return
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            await expectBadges(bar('Hab block Selected'), kind)
        })
    }
})
