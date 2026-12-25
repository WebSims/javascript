import { createContext, useContext } from 'react'
import type { Crowd, Shown } from '@/core/stepViews'

// Every object is a character: a shape in a vivid color, with eyes. A link to it is the ghost
// of that character: the same shape and eyes, pale. So the viewer sees which object a name
// leads to without reading anything, and never takes the link for the object itself.
//
// How rich the characters are depends on how many objects the run ever has at once (Crowd.peak).
// A few of them are plain shapes. More of them need shapes that are less alike, and when those
// run out, they dress up.

export const PLAIN_SHAPES = ['circle', 'triangle', 'square', 'flower', 'drop', 'hexagon', 'dome', 'diamond'] as const
export const RICH_SHAPES = ['cat', 'star', 'heart', 'bunny', 'clover', 'bear', 'frog', 'crown'] as const
export type FaceShape = typeof PLAIN_SHAPES[number] | typeof RICH_SHAPES[number]

export const EXTRAS = ['glasses', 'party-hat', 'bow-tie', 'headphones', 'top-hat', 'scarf', 'sprout'] as const
export type FaceExtra = typeof EXTRAS[number] | 'none'

const FACE_COLORS = ['#0a6cff', '#ff6200', '#f5148c', '#00a83e', '#7a26ff', '#f7b500', '#00aebd', '#ee1c2e']

export type Face = {
    shape: FaceShape
    color: string
    extra: FaceExtra
}

// The most objects at once that are told apart by plain shapes alone, and by all the shapes.
export const PLAIN_LIMIT = PLAIN_SHAPES.length
export const SHAPE_LIMIT = PLAIN_LIMIT + RICH_SHAPES.length

const ALL_SHAPES = [...PLAIN_SHAPES, ...RICH_SHAPES]

// The character with this number, in a run that has at most `peak` objects at once. Below
// PLAIN_LIMIT no two share a shape or a color, below SHAPE_LIMIT no two share a shape. After
// that a shape comes back with something else on, and later in another color.
export const toFace = (slot: number, peak: number): Face => {
    if (peak <= PLAIN_LIMIT) return { shape: PLAIN_SHAPES[slot % PLAIN_LIMIT], color: FACE_COLORS[slot % FACE_COLORS.length], extra: 'none' }
    const shape = slot % SHAPE_LIMIT
    const lap = Math.floor(slot / SHAPE_LIMIT)
    // each second half of the shapes starts one color later: two that share a color never look alike
    const color = FACE_COLORS[(slot + Math.floor(shape / PLAIN_LIMIT) * 3 + lap) % FACE_COLORS.length]
    if (peak <= SHAPE_LIMIT) return { shape: ALL_SHAPES[shape], color, extra: 'none' }
    return { shape: ALL_SHAPES[shape], color, extra: EXTRAS[(shape + lap) % EXTRAS.length] }
}

// The face of an object by its ref, in the run on the stage.
export const getFace = (crowd: Crowd | null, ref: number): Face => toFace(crowd?.slots.get(ref) ?? Math.abs(ref), crowd?.peak ?? 0)

// Whether a value is drawn as a ghost: it is a link to an object, an array or a promise that is
// on the stage.
export const isGhost = (value: Pick<Shown, 'type' | 'ref'>) =>
    (value.type === 'object' || value.type === 'array' || value.type === 'promise') && value.ref !== undefined

// The objects of the run on the stage. Outside a run every object still gets a plain face.
export const CrowdContext = createContext<Crowd | null>(null)

export const useFace = (ref: number): Face => getFace(useContext(CrowdContext), ref)
