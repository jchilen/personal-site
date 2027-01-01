// Never the same twice, even if a field goes away and comes back, since undo steps go by it
let lastRun = 0

/** A new number for the next change in the Selected panel. Changes with the same one are one undo step */
export function nextRun(): number {
    lastRun += 1
    return lastRun
}
