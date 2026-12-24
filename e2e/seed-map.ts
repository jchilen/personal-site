import type { Page } from '@playwright/test'

/** A 6 × 5 hex map with one height 2 object on it, in the format the page saves */
export const PAINTED_MAP = {
    version: 1,
    grid: { kind: 'hex', cols: 6, rows: 5 },
    tiles: [
        ['0,0', { color: '#eab308', height: 2 }],
        ['1,0', { color: '#eab308', height: 2 }],
    ],
    zones: [],
    legend: [],
    customZoneTypes: [],
    zoneStampSizes: {},
}

/** Puts a map where the page autosaves, before the page opens. A reload keeps later changes */
export async function seedMap(page: Page, map: unknown): Promise<void> {
    await page.addInitScript((saved) => {
        if (sessionStorage.getItem('seeded')) return
        sessionStorage.setItem('seeded', 'yes')
        localStorage.setItem('map-maker-map', saved)
    }, JSON.stringify(map))
}
