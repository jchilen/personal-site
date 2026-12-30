/** The phone drawer's heights, as shares of the window */
export const PEEK = 0.4
export const TALL = 0.85

export type DrawerTab = 'legend' | 'zones' | 'selected'

export const DRAWER_TABS: readonly { tab: DrawerTab; label: string }[] = [
    { tab: 'legend', label: 'Objects' },
    { tab: 'zones', label: 'Zones' },
    { tab: 'selected', label: 'Selected' },
]
