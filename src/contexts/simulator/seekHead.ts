import { useSyncExternalStore } from 'react'

// The knob of the step slider while the viewer holds it. It stands at a place between two
// steps, like 12.4: four tenths of the way from step 12 to step 13. The canvas shows that very
// moment of the change between them, so the viewer can move through a step as slowly as they
// like. When the knob is let go, it is null again: the player is on a step.
//
// It changes at every move of the pointer, far more often than React should draw the page, so
// it lives outside the state of the simulator. Whoever needs it listens.
export type SeekHead = {
    get: () => number | null
    set: (place: number | null) => void
    subscribe: (listener: () => void) => () => void
}

export const createSeekHead = (): SeekHead => {
    let place: number | null = null
    const listeners = new Set<() => void>()
    return {
        get: () => place,
        set: next => {
            if (next === place) return
            place = next
            listeners.forEach(listener => listener())
        },
        subscribe: listener => {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

// The place of the knob while it is held, for a part of the page that draws it.
export const useSeekPlace = (head: SeekHead) => useSyncExternalStore(head.subscribe, head.get, head.get)
