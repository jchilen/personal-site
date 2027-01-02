import type { Page } from '@playwright/test'

/** What the page gives a new map */
export const DEFAULT_LEGEND = [
    { color: '#137ece', height: 'half', footprint: 1 },
    { color: '#bbea7a', height: 1, footprint: 1 },
    { color: '#e66e6a', height: 2, footprint: 2 },
    { color: '#b4acfa', height: 3, footprint: 3 },
].map((type, i) => ({ id: `default-${i + 1}`, ...type, flipped: false }))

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

/** A hex map with one object on it and a name, in the format the page saves now */
export const namedMap = (name: string): object => ({
    version: 8,
    name,
    grid: { kind: 'hex', cols: 12, rows: 10 },
    colors: { background: '#000000', grid: '#5b5f66' },
    tiles: ['0,0', '1,0'].map((id) => [
        id,
        { color: '#eab308', height: 2, lastNumber: 2, object: 1 },
    ]),
    zones: [],
    legend: [
        { id: 'a', color: '#eab308', height: 2, lastNumber: 2, footprint: 1 },
    ],
    customZoneTypes: [],
    zoneStampSizes: {},
})
