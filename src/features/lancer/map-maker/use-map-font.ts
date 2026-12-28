import { useEffect, useState } from 'react'
import { MAP_FONT, MAP_FONT_WEIGHT } from './measure-label'

const FONT = `${MAP_FONT_WEIGHT} 16px ${MAP_FONT}`
// A character from each font, since a font only downloads for text that needs it
const SAMPLE = '1∞'

/** Whether the map's font has loaded, which measuring its text depends on */
export function useMapFont(): boolean {
    const [ready, setReady] = useState(() => document.fonts.check(FONT, SAMPLE))
    useEffect(() => {
        let current = true
        const finish = (): void => {
            if (current) setReady(true)
        }
        // If it can't load, the browser's fallback font is what gets drawn and measured
        document.fonts.load(FONT, SAMPLE).then(finish, finish)
        return () => {
            current = false
        }
    }, [])
    return ready
}
