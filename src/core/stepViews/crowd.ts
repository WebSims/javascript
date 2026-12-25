import type { Crowd } from '@/core/stepViews/types'

// Who is who among the objects of a run. The stage draws every object as a character of its
// own. How many different ones it needs is the most objects there ever are at once, and an
// object that has left lets go of its number, so a run that makes one object after another
// needs few.

// An object the stage draws, and the first step it is there.
export type Birth = { ref: number, step: number }

// How often a run is asked what is loose at a step. That takes a walk through the whole memory,
// so a long run is asked at so many steps and not at every one: an object then counts as there
// until the next step that was asked, a little longer than it is.
const MAX_LOOKS = 400
const MIN_LOOKS = 100
const MAX_WALK = 600_000

type Search = { low: number, high: number, asked: Birth[] }

// The last step each object is on the stage, by its ref: it fades at the first step nothing links
// to it, and is gone during the next one. An object that is loose once stays so, so the step is
// found by halving, for all of them together.
const findEnds = (births: Birth[], length: number, looseAt: (index: number) => Set<number>): Map<number, number> => {
    const ends = new Map<number, number>()
    const last = length - 1
    const looseAtLast = looseAt(last)
    for (const { ref } of births) if (!looseAtLast.has(ref)) ends.set(ref, last)
    // What is asked about in a search is linked, or not made yet, before `low`, and loose at
    // `high`. The searches take turns, so when the looks run out each is about as narrow.
    const searches: Search[] = [{ low: 0, high: last, asked: births.filter(({ ref }) => looseAtLast.has(ref)) }]
    let looks = Math.max(MIN_LOOKS, Math.min(MAX_LOOKS, Math.floor(MAX_WALK / births.length)))
    for (const { low, high, asked } of searches) {
        if (asked.length === 0) continue
        if (low === high || looks <= 0) {
            for (const { ref } of asked) ends.set(ref, high + 1)
            continue
        }
        const middle = Math.floor((low + high) / 2)
        const loose = looseAt(middle)
        looks--
        searches.push(
            { low, high: middle, asked: asked.filter(({ ref }) => loose.has(ref)) },
            { low: middle + 1, high, asked: asked.filter(({ ref }) => !loose.has(ref)) },
        )
    }
    return ends
}

// Gives every object a number that no other object has while it is there. A number that is free
// again comes back as late as it can: the character of an object that has just left does not
// turn up as another one right away. `few` objects or less keep a number each.
export const countCrowd = (births: Birth[], length: number, looseAt: (index: number) => Set<number>, few: number): Crowd => {
    const slots = new Map<number, number>()
    if (births.length <= few) {
        births.forEach(({ ref }, place) => slots.set(ref, place))
        return { peak: births.length, slots }
    }
    const inOrder = [...births].sort((a, b) => a.step - b.step || a.ref - b.ref)
    const ends = findEnds(inOrder, length, looseAt)
    const endOf = (birth: Birth) => ends.get(birth.ref) ?? length
    let there: Birth[] = []
    let peak = 0
    for (const birth of inOrder) {
        there = there.filter(other => endOf(other) >= birth.step)
        there.push(birth)
        peak = Math.max(peak, there.length)
    }
    // how many numbers go round: at least a few, so that they come back late
    const size = Math.max(peak, few)
    const until = new Array<number>(size).fill(-1)
    let next = 0
    for (const birth of inOrder) {
        while (until[next % size] >= birth.step) next++
        const slot = next % size
        slots.set(birth.ref, slot)
        until[slot] = endOf(birth)
        next++
    }
    return { peak, slots }
}
