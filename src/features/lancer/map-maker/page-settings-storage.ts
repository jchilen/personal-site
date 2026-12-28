import { addRecentColor, isHexColor, MAX_RECENT_COLORS } from './palette'
import {
    restoreMapSettings,
    restoreNewMapChoices,
    type MapSettings,
    type NewMapChoices,
} from './page-settings'

const NEW_MAP_KEY = 'map-maker-new-map'
const SETTINGS_KEY = 'map-maker-settings'
const RECENT_COLORS_KEY = 'map-maker-recent-colors'

// Browser storage can be unavailable (some private windows) or hold anything, so neither throws

function read(key: string): unknown {
    try {
        return JSON.parse(localStorage.getItem(key) ?? 'null')
    } catch {
        return null
    }
}

function write(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value))
    } catch {
        // Storage is unavailable or full; the page still works, it just won't remember
    }
}

export function loadNewMapChoices(): NewMapChoices {
    return restoreNewMapChoices(read(NEW_MAP_KEY))
}

export function storeNewMapChoices(choices: NewMapChoices): void {
    write(NEW_MAP_KEY, choices)
}

export function loadMapSettings(): MapSettings {
    return restoreMapSettings(read(SETTINGS_KEY))
}

export function storeMapSettings(settings: MapSettings): void {
    write(SETTINGS_KEY, settings)
}

export function loadRecentColors(): readonly string[] {
    const saved = read(RECENT_COLORS_KEY)
    return Array.isArray(saved)
        ? saved.filter(isHexColor).slice(0, MAX_RECENT_COLORS)
        : []
}

export function storeRecentColor(color: string): void {
    write(RECENT_COLORS_KEY, addRecentColor(loadRecentColors(), color))
}
