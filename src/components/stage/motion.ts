import { createContext, useContext, useInsertionEffect, useLayoutEffect, useRef } from 'react'
import type { Anchor } from '@/core/stepViews'

// How long each kind of movement takes, in milliseconds, at normal speed.
export const TIMING = {
    // a call's card opening
    move: 520,
    // a value travelling from where it was to where it is needed
    flight: 680,
    // a part of the code turning into its value
    morph: 340,
    // something small showing up: a new variable, a value dropping into its box
    pop: 300,
    // a variable showing up in a burst: a scope makes all its variables, one right after another
    burst: 170,
    // the ring that leaves a target when a value has landed
    ring: 380,
    // the camera flying to the call that runs now
    camera: 620,
    // memory that stays alive when its call is over: it comes forward while the card steps back
    keep: 700,
    // a value that lands is squashed for a moment
    impact: 220,
    // the shockwave that goes out from where a value lands
    shock: 380,
    // an envelope of values opening just before it lands
    open: 140,
    // the camera alone, when the player jumps further than one step: nothing else plays
    jump: 300,
}

// A function is called, one thing after another, in milliseconds after the start of the step: its
// spirit flies from memory to the call and lands there (TIMING.flight), its play button is
// pressed, a light runs from the button to the scroll of the function, and that scroll lights up.
export const PRESS = { at: 800, duration: 440, light: 1080, lands: 1500, glow: 220 }

// A card comes out of a scroll: a copy of the scroll rises from it (`rise`), then it moves to its
// place together with the camera (`move`), and then the line from the call reaches it (`link`).
export const COPY = { rise: 620, move: 700, link: 360 }

export const EASING = {
    move: 'cubic-bezier(0.22, 1, 0.36, 1)',
    flight: 'cubic-bezier(0.45, 0, 0.25, 1)',
    pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    // the way the camera flies: what moves together with the camera moves like this
    camera: 'cubic-bezier(0.65, 0, 0.35, 1)',
}

// A value waits this share of its flight before it leaves.
export const LEAD = 0.2

// How long after the one before it a variable of a burst shows up, and the longest that the last
// of them waits: a scope with many variables fires them faster.
const BURST = { gap: 55, last: 440 }

// When each of the `count` variables that a scope makes shows up, in milliseconds.
export const getBurstTimes = (count: number): number[] => {
    const gap = Math.min(BURST.gap, BURST.last / Math.max(1, count - 1))
    return Array.from({ length: count }, (_, position) => position * gap)
}

type FilmTiming = {
    // when the movement starts, in milliseconds after the start of the film
    at?: number
    duration: number
    easing?: string
}

// The change from one step to the next, as a film. Every movement of the step is a part of it,
// with its own start and length. A film has no clock of its own: whoever shows it says which
// moment to show. So the same film plays forward, backward, fast or slow, like a video.
export type Film = {
    // how long the film is, in milliseconds at normal speed
    getLength: () => number
    // the moment it shows now; past its length for a film that waits on its last moment
    getTime: () => number
    // Adds a movement: `keyframes` go from how the element looked before the step to how it looks after.
    add: (element: Element | null | undefined, keyframes: Keyframe[], timing: FilmTiming) => void
    seek: (time: number) => void
    // Takes every movement off the page again. What is left is the page as it is.
    clear: () => void
}

// Stands for the end of a film whose length is not known yet.
const THE_END = 1e7

// `isAtEnd` makes a film that starts on its last moment, to be played backward.
export const createFilm = (isAtEnd = false): Film => {
    let parts: Animation[] = []
    let length = 0
    let time = isAtEnd ? THE_END : 0

    return {
        getLength: () => length,
        getTime: () => time,
        add: (element, keyframes, { at = 0, duration, easing = 'linear' }) => {
            if (!element) return
            const part = element.animate(keyframes, { delay: at, duration, easing, fill: 'both' })
            part.pause()
            part.currentTime = time
            parts.push(part)
            length = Math.max(length, at + duration)
        },
        seek: moment => {
            time = moment
            parts.forEach(part => { part.currentTime = moment })
        },
        clear: () => {
            parts.forEach(part => part.cancel())
            parts = []
            length = 0
        },
    }
}

// The play button of a spirit comes forward, goes down, and lets go.
export const pressPlay = (film: Film, spirit: Element | null) => film.add(
    spirit?.querySelector('[data-play]'),
    [
        { transform: 'scale(1)' },
        { transform: 'scale(1.7)', offset: 0.35, easing: 'ease-in' },
        { transform: 'scale(1.1)', offset: 0.6, easing: 'ease-out' },
        { transform: 'scale(1.45)', offset: 0.78 },
        { transform: 'scale(1)' },
    ],
    { at: PRESS.at, duration: PRESS.duration, easing: 'ease-out' },
)

export type StageMotion = {
    // The film of the change of step that is on the screen now. null when the canvas stands still.
    film: Film | null
    // When the values that fly in this step land, in milliseconds after the start of the film.
    // 0 when nothing flies.
    land: number
    // where they land
    targets: Anchor[]
}

export const StageMotionContext = createContext<StageMotion>({ film: null, land: 0, targets: [] })

export const useStageMotion = () => useContext(StageMotionContext)

// Lets a part of the stage add its movements to every film, once the page is laid out and
// before it is painted. The film takes them off again by itself.
export const useFilmParts = (addParts: (film: Film) => void) => {
    const { film } = useStageMotion()
    const latest = useRef(addParts)
    useInsertionEffect(() => {
        latest.current = addParts
    })

    useLayoutEffect(() => {
        if (film) latest.current(film)
    }, [film])
}

const isSameRange = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]

// A value that flies to a place takes its place there when it lands; anything else changes at
// the start of the film. These say when, for each kind of place.
export const useMemoryLanding = (layerId: number, name: string, scope: number) => {
    const { land, targets } = useStageMotion()
    return targets.some(target => target.place === 'memory' && target.layerId === layerId && target.name === name && (target.scope === undefined || target.scope === scope)) ? land : 0
}

// the same for a row of an object
export const useRowLanding = (ref: number, key: string) => {
    const { land, targets } = useStageMotion()
    return targets.some(target => target.place === 'object' && target.ref === ref && target.key === key) ? land : 0
}

export const useResultLanding = (layerId: number) => {
    const { land, targets } = useStageMotion()
    return targets.some(target => target.place === 'result' && target.layerId === layerId) ? land : 0
}

export const getCodeLanding = ({ land, targets }: StageMotion, layerId: number, range: [number, number]) =>
    targets.some(target => target.place === 'code' && target.layerId === layerId && isSameRange(target.range, range)) ? land : 0

export const isMotionReduced = () =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The clock of the films. It is the page's own animation clock, so tools that slow the page's
// animations down slow the films down with them.
export const getNow = () => {
    const time = typeof document !== 'undefined' ? document.timeline?.currentTime : null
    return typeof time === 'number' ? time : performance.now()
}
