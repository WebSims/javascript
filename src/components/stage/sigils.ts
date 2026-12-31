import { numberOfMark } from '@/core/stepViews/scrolls'

// Every function has a sigil: a cut shape in one vivid color, with fine facets in it. It stands
// on the function's scroll. A link to the function is the spirit of that sigil (Sigil.tsx): the
// same shape, pale, with eyes, and with a button that plays the scroll.
// The objects are round and soft (faces.ts); a sigil has sharp corners. All of it is drawn in a
// square of 64 by 64.

export type SigilShape = {
    // the outline
    body: string
    // the facets: fine lines of light on it
    lines: string
    // the middle between the eyes of its spirit
    eyes: [number, number]
}

const fix = (value: number) => Math.round(value * 100) / 100
// a point around the middle, `turn` in parts of a whole turn from the top
const at = (reach: number, turn: number, [x, y] = [32, 32]) => {
    const angle = (turn - 0.25) * 2 * Math.PI
    return `${fix(x + reach * Math.cos(angle))} ${fix(y + reach * Math.sin(angle))}`
}
const range = (count: number) => Array.from({ length: count }, (_, index) => index)
const polygon = (points: string[]) => `M ${points.join(' L ')} Z`
const star = (count: number, outer: number, inner: number) => polygon(range(count * 2).map(index => at(index % 2 === 0 ? outer : inner, index / (count * 2))))
const rays = (count: number, from: number, to: number, shift = 0) => range(count).map(index => `M ${at(from, (index + shift) / count)} L ${at(to, (index + shift) / count)}`).join(' ')
const dot = (x: number, y: number, r: number) => `M ${fix(x - r)} ${fix(y)} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`
const ring = (count: number, reach: number, r: number, shift = 0) => range(count).map(index => {
    const [x, y] = at(reach, (index + shift) / count).split(' ').map(Number)
    return dot(x, y, r)
}).join(' ')
const diamond = (reach: number) => polygon([0, 1, 2, 3].map(index => at(reach, index / 4)))

const SHAPES: SigilShape[] = [
    { body: star(14, 31, 20), lines: `${rays(14, 11, 27)} ${rays(14, 14, 19, 0.5)}`, eyes: [32, 31] },
    { body: diamond(31), lines: `${diamond(24)} ${diamond(17)} ${diamond(10)}`, eyes: [32, 32] },
    { body: `${dot(32, 32, 15)} ${ring(12, 20, 3.4)} ${ring(12, 27, 2.3, 0.5)}`, lines: `${ring(8, 9.5, 0.6)} ${ring(4, 4, 0.6)}`, eyes: [32, 32] },
    { body: 'M 7 3 H 57 L 38 32 L 57 61 H 7 L 26 32 Z', lines: 'M 14 9 H 50 M 18 15 H 46 M 22 21 H 42 M 26 27 H 38 M 26 37 H 38 M 22 43 H 42 M 18 49 H 46 M 14 55 H 50', eyes: [32, 14] },
    { body: polygon(range(4).flatMap(index => [at(31, index / 4), at(31, index / 4 + 0.125), at(12, index / 4 + 0.2)])), lines: `${range(4).map(index => `M 32 32 L ${at(29, index / 4 + 0.06)} M 32 32 L ${at(27, index / 4 + 0.11)}`).join(' ')}`, eyes: [32, 31] },
    { body: 'M 14 7 H 50 L 62 24 L 32 60 L 2 24 Z', lines: 'M 2 24 H 62 M 14 7 L 21 24 L 32 7 L 43 24 L 50 7 M 21 24 L 32 60 L 43 24', eyes: [32, 26] },
    { body: polygon(range(8).flatMap(index => [at(30, (index - 0.22) / 8), at(30, (index + 0.22) / 8), at(23, (index + 0.32) / 8), at(23, (index + 0.68) / 8)])), lines: `${dot(32, 32, 18)} ${rays(16, 12, 16)}`, eyes: [32, 32] },
    { body: 'M 32 2 C 48 12 58 22 62 32 C 58 42 48 52 32 62 C 16 52 6 42 2 32 C 6 22 16 12 32 2 Z', lines: 'M 32 6 C 12 22 12 42 32 58 M 32 6 C 22 22 22 42 32 58 M 32 6 C 42 22 42 42 32 58 M 32 6 C 52 22 52 42 32 58', eyes: [32, 32] },
    { body: star(4, 32, 13), lines: `${star(4, 22, 9)} ${rays(4, 0, 29)}`, eyes: [32, 32] },
    { body: `M 32 60 L ${range(7).map(index => `${at(50, (index - 3) / 22 , [32, 58])} L ${at(43, (index - 2.5) / 22, [32, 58])}`).slice(0, 7).join(' L ').replace(/ L [^L]*$/, '')} Z`, lines: range(7).map(index => `M 32 57 L ${at(46, (index - 3) / 22, [32, 58])}`).join(' '), eyes: [32, 26] },
    { body: polygon(range(6).flatMap(index => [at(31, (index - 0.2) / 6), at(31, (index + 0.2) / 6), at(14, (index + 0.5) / 6)])), lines: `${rays(6, 5, 27)} ${range(6).map(index => `M ${at(24, (index - 0.16) / 6)} L ${at(18, index / 6)} L ${at(24, (index + 0.16) / 6)}`).join(' ')}`, eyes: [32, 32] },
    { body: 'M 33 1 C 37 14 56 24 55 42 C 54 55 44 62 32 62 C 20 62 9 54 9 41 C 9 32 15 27 18 19 C 22 23 23 26 24 29 C 30 21 33 12 33 1 Z', lines: 'M 33 15 C 36 25 48 31 47 43 C 46 51 40 56 32 56 C 24 56 17 51 17 42 M 32 28 C 34 34 41 37 40 44 C 39 49 36 51 32 51 C 28 51 24 48 25 43', eyes: [32, 41] },
    { body: 'M 32 1 L 42 14 V 22 L 52 16 L 61 28 V 60 H 3 V 34 L 12 22 L 22 28 V 14 Z', lines: 'M 32 1 V 60 M 42 22 V 60 M 22 28 V 60 M 52 16 V 60 M 12 22 V 60', eyes: [32, 38] },
]

const COLORS = ['#7c2dff', '#00a59b', '#ff2b45', '#0a78ff', '#ff7a00', '#e01592', '#12a150', '#b45cff']

export type Sigil = { shape: SigilShape, color: string }

// There are 13 shapes and 8 colors, and both change from one function to the next: they come
// together again only after 104 functions. The functions that a class or an object keeps to
// itself start from the other end.
const COUNT = SHAPES.length * COLORS.length
export const getSigil = (mark: string): Sigil => {
    const { number, isMember } = numberOfMark(mark)
    const slot = isMember ? COUNT - 1 - number % COUNT : number % COUNT
    return { shape: SHAPES[slot % SHAPES.length], color: COLORS[slot % COLORS.length] }
}
