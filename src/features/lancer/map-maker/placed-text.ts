/** The room some text takes up, in map pixels */
export type TextBox = {
    left: number
    right: number
    top: number
    bottom: number
}

function sharedLength(
    [from, to]: [number, number],
    [otherFrom, otherTo]: [number, number],
): number {
    return Math.min(to, otherTo) - Math.max(from, otherFrom)
}

// Rounding can leave boxes that should just touch a hair over each other
const TOUCHING = 0.01

/** How much of two boxes overlaps, in square pixels. Boxes that only touch don't overlap */
function overlap(a: TextBox, b: TextBox): number {
    const across = sharedLength([a.left, a.right], [b.left, b.right])
    const down = sharedLength([a.top, a.bottom], [b.top, b.bottom])
    return across > TOUCHING && down > TOUCHING ? across * down : 0
}

// More squares than a row of the largest map has, so each one's number is its own
const ROW_LENGTH = 1000

/** Text that's already on the map, by where it is, so a new one is only compared with those near it */
export class PlacedText {
    private readonly nearby = new Map<number, TextBox[]>()
    private readonly tileSize: number

    constructor(tileSize: number) {
        this.tileSize = tileSize
    }

    add(box: TextBox): void {
        for (const id of this.squaresUnder(box)) {
            const boxes = this.nearby.get(id)
            if (boxes) boxes.push(box)
            else this.nearby.set(id, [box])
        }
    }

    isFree(box: TextBox): boolean {
        return this.squaresUnder(box).every(
            (id) =>
                !this.nearby.get(id)?.some((other) => overlap(box, other) > 0),
        )
    }

    /** How much of a box is already covered, in square pixels */
    covered(box: TextBox): number {
        const near = new Set(
            this.squaresUnder(box).flatMap((id) => this.nearby.get(id) ?? []),
        )
        return [...near].reduce((sum, other) => sum + overlap(box, other), 0)
    }

    // A plain square lattice, whatever the map's own tiles are
    private squaresUnder({ left, right, top, bottom }: TextBox): number[] {
        const square = (at: number): number => Math.floor(at / this.tileSize)
        const ids: number[] = []
        for (let row = square(top); row <= square(bottom); row++) {
            for (let col = square(left); col <= square(right); col++) {
                ids.push(row * ROW_LENGTH + col)
            }
        }
        return ids
    }
}
