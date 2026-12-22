// On its own, without the engine: the lists of puzzles and bug hunts use it, and the page of
// lessons reads those lists (see lib/tests/lightPages.test.ts).

// The same order every time for the same seed, so tiles don't jump when the page draws again.
export const shuffle = <Item>(items: Item[], seed: number): Item[] => {
    const mixed = [...items]
    let state = seed + 1
    for (let index = mixed.length - 1; index > 0; index--) {
        state = (state * 1103515245 + 12345) % 2147483648
        const other = state % (index + 1)
        const kept = mixed[index]
        mixed[index] = mixed[other]
        mixed[other] = kept
    }
    return mixed
}
