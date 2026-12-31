import { Shown } from '@/core/stepViews'
import { isGhost } from '@/components/stage/faces'

// The shape of the tray that holds a value (see Box.tsx): a low paper tray for a desk, open at
// the top, with a cut-out in the middle of its front wall. One camera looks at it, from the front
// and above, and everything is drawn through that camera: the walls, the floor, the glass lid,
// and the sheet of paper in it with what is printed on it. No rendering here.

// The size of a tray, in design pixels, as a thing: how wide, how deep and how high it is.
const TRAY = { width: 124, depth: 50, height: 47, wall: 3 }
// how far the sheet lies under the upper edge of the tray, and from its walls
const SHEET = { under: 11, side: 8, front: 4, back: 5 }
// The cut-out: how wide it is at the top, how deep, and how far its sides slant.
const CUT = { width: 60, depth: 9, slope: 7, round: 4 }
// the camera: how far down it looks, and how far away it is
const PITCH = (50 * Math.PI) / 180
const DISTANCE = 240
const [SIN, COS] = [Math.sin(PITCH), Math.cos(PITCH)]

// The boxes of properties are the same tray, a little smaller.
export const SMALL = 0.8

type Point = [number, number]

// Where a point of the tray is seen. `x` is measured from the middle, `y` up from the upper
// edge, `z` back from the front wall. The front wall's upper edge is seen at height 0.
const project = (x: number, y: number, z: number): Point => {
    const size = DISTANCE / (DISTANCE + z * COS - y * SIN)
    return [x * size, -(y * COS + z * SIN) * size]
}

const HALF = TRAY.width / 2
const round = (value: number) => Math.round(value * 100) / 100

// how much of a tray is seen above the upper edge of its front wall, and under it
export const OPEN = Math.round(-project(0, 0, TRAY.depth)[1])
export const FRONT = Math.round(project(0, -TRAY.height, 0)[1])
export const WIDTH = TRAY.width

const toPath = (points: Point[]) => `M ${points.map(([x, y]) => `${round(x + HALF)} ${round(y + OPEN)}`).join(' L ')} Z`

// A path whose corners are round: every point has how round it is.
const toRoundPath = (points: { at: Point, r: number }[]) => {
    const parts = points.map(({ at, r }, index) => {
        const before = points[(index + points.length - 1) % points.length].at
        const after = points[(index + 1) % points.length].at
        const toward = (to: Point): Point => {
            const [dx, dy] = [to[0] - at[0], to[1] - at[1]]
            const length = Math.hypot(dx, dy)
            const part = Math.min(r, length / 2) / length
            return [at[0] + dx * part, at[1] + dy * part]
        }
        const show = ([x, y]: Point) => `${round(x + HALF)} ${round(y + OPEN)}`
        return `${index === 0 ? 'M' : 'L'} ${show(toward(before))} Q ${show(at)} ${show(toward(after))}`
    })
    return `${parts.join(' ')} Z`
}

// a flat part at one height, from one side to the other
const toLevel = (half: number, y: number, front: number, back: number): Point[] =>
    [project(-half, y, back), project(half, y, back), project(half, y, front), project(-half, y, front)]

const inner = HALF - TRAY.wall
const far = TRAY.depth - TRAY.wall
const floor = -TRAY.height

// The front wall, `z` back from the front, with its cut-out. Its face is at 0, and the inner
// side of the wall, which shows as the edge, a wall's thickness behind it.
const toFrontWall = (z: number): { at: Point, r: number }[] => {
    const [top, bottom] = [CUT.width / 2, CUT.width / 2 - CUT.slope]
    return [
        { at: project(-HALF, 0, z), r: 1.5 },
        { at: project(-top, 0, z), r: CUT.round },
        { at: project(-bottom, -CUT.depth, z), r: CUT.round },
        { at: project(bottom, -CUT.depth, z), r: CUT.round },
        { at: project(top, 0, z), r: CUT.round },
        { at: project(HALF, 0, z), r: 1.5 },
        { at: project(HALF, floor, z), r: 3 },
        { at: project(-HALF, floor, z), r: 3 },
    ]
}

export const PATHS = {
    // the edges of the walls, seen from above
    edge: toRoundPath(toLevel(HALF, 0, 0, TRAY.depth).map(at => ({ at, r: 2.5 }))),
    left: toPath([project(-inner, 0, far), project(-inner, floor, far), project(-inner, floor, 0), project(-inner, 0, 0)]),
    right: toPath([project(inner, 0, far), project(inner, floor, far), project(inner, floor, 0), project(inner, 0, 0)]),
    back: toPath([project(-inner, 0, far), project(inner, 0, far), project(inner, floor, far), project(-inner, floor, far)]),
    floor: toPath(toLevel(inner, floor, 0, far)),
    // the front wall: its edge, and its face
    frontEdge: toRoundPath(toFrontWall(TRAY.wall)),
    front: toRoundPath(toFrontWall(0)),
    // the lid lies on the edges
    lid: toRoundPath(toLevel(HALF - 1, 0, 1, TRAY.depth - 1).map(at => ({ at, r: 2 }))),
}

// how far down the cut-out goes: under it is the room for the name
export const CUT_DEPTH = Math.round(project(0, -CUT.depth, 0)[1])

// The sheet of paper, as it is before it lies down: what is printed on it is laid out here.
export const PAPER = { width: TRAY.width - 2 * SHEET.side, height: TRAY.depth - SHEET.front - SHEET.back }

// Lays a flat element down on a level of the tray, `under` its upper edge and `front` pixels back
// from the front wall. The element stands with the middle of its lower edge in the middle of the
// front wall's upper edge, and is turned around that point.
const toLying = (under: number, front: number, scale: number) => {
    const values = [
        scale, 0, 0, 0,
        0, scale * SIN, 0, -COS / DISTANCE,
        0, 0, 1, 0,
        0, scale * (under * COS - front * SIN), 0, 1 + (front * COS + under * SIN) / DISTANCE,
    ]
    return `matrix3d(${values.map(value => Math.round(value * 1e5) / 1e5).join(', ')})`
}
export const PAPER_LIES = { normal: toLying(SHEET.under, SHEET.front, 1), small: toLying(SHEET.under, SHEET.front, SMALL) }

// where the middle of the sheet is seen, above the upper edge of the front wall
export const PAPER_MIDDLE = -project(0, -SHEET.under, SHEET.front + PAPER.height / 2)[1]

// JetBrains Mono: every character is 0.6 of the font size wide.
const CHAR_RATIO = 0.6
const PAPER_PAD = 6
const MAX_FONT = 33
const MIN_FONT = 14

// how many characters fit on a sheet
export const MAX_PRINT = Math.floor((PAPER.width - 2 * PAPER_PAD) / (MIN_FONT * CHAR_RATIO))

// Printed as big as the sheet allows: a short value is big, a long one smaller.
export const getPrintFont = (text: string) =>
    Math.min(MAX_FONT, Math.floor((PAPER.width - 2 * PAPER_PAD) / (Math.max(1, text.length) * CHAR_RATIO)))

// A plain value is printed on a sheet of paper. A link to an object is the object's ghost, and a
// function of the program its spirit: they stand in the tray themselves.
export const isPrinted = (value: Shown) => value.mark === undefined && !isGhost(value)
