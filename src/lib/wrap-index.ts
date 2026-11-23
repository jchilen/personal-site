/**
 * Steps through a list that loops around: one past the end comes back to the start, and one
 * before the start goes to the end. JavaScript's % keeps the sign of the number being divided, so
 * -1 % 9 is -1, not 8. Adding the length before the second % makes it come out positive
 */
export function wrapIndex(index: number, length: number): number {
    return ((index % length) + length) % length
}
