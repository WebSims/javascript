// Where the parts of the code stand on screen, for what is drawn behind the text of the editor:
// the boxes of more than one line, and the light on the part under the mouse.
import type { EditorView } from '@codemirror/view'
import type { Box } from '@/components/motion/GlideBox'
import { RING_ROOMS } from '@/components/code-view/context'
import type { Range } from '@/components/code-view/source'
import { getBoxes, isFill } from './boxes'

type Edges = { left: number, top: number, right: number, bottom: number }

// A part that starts in the middle of a line, or ends in one, leaves out the code beside it there.
export type Frame = Edges & {
    start?: { left: number, bottom: number }
    end?: { right: number, top: number }
}

// the room a box keeps around what is inside it, as in boxes.ts
const ROOM_X = 6
const ROOM_Y = 4

const join = (all: Edges[]): Edges => ({
    left: Math.min(...all.map(edges => edges.left)),
    top: Math.min(...all.map(edges => edges.top)),
    right: Math.max(...all.map(edges => edges.right)),
    bottom: Math.max(...all.map(edges => edges.bottom)),
})

// Reads the places of all the parts that are drawn right now. The editor draws only the lines on
// screen and a few more, so a long part may go on where nothing is drawn.
export const readFrames = (view: EditorView) => {
    const boxes = getBoxes(view.state)
    const origin = view.scrollDOM.getBoundingClientRect()
    const shiftX = view.scrollDOM.scrollLeft - origin.left
    const shiftY = view.scrollDOM.scrollTop - origin.top
    const toEdges = (rect: DOMRect): Edges => ({ left: rect.left + shiftX, top: rect.top + shiftY, right: rect.right + shiftX, bottom: rect.bottom + shiftY })
    const pieces = new Map<number, HTMLElement[]>()
    view.contentDOM.querySelectorAll<HTMLElement>('[data-part]').forEach(element => {
        const index = Number(element.dataset.part)
        const known = pieces.get(index)
        if (known) known.push(element)
        else pieces.set(index, [element])
    })
    const parts = boxes?.outline.parts ?? []
    const children = new Map<number, number[]>()
    for (const index of pieces.keys()) {
        // a { } block draws nothing: what is in it belongs to the part around it
        let parent = parts[index]?.parent ?? null
        while (parent !== null && parts[parent].isContents) parent = parts[parent].parent
        if (parent === null) continue
        const known = children.get(parent)
        if (known) known.push(index)
        else children.set(parent, [index])
    }

    // where a place of the outline is by now
    const toPlace = (place: number, side: 1 | -1) => Math.min(boxes?.since ? boxes.since.mapPos(place, side) : place, view.state.doc.length)
    // top and bottom of the line of a place, also when the line is not drawn
    const readRow = (place: number) => {
        const row = view.lineBlockAt(place)
        return { top: view.documentTop + row.top + shiftY, bottom: view.documentTop + row.bottom + shiftY }
    }

    const known = new Map<number, Frame | null>()
    const read = (index: number): Frame | null => {
        const kept = known.get(index)
        if (kept !== undefined) return kept
        const own = pieces.get(index)
        let frame: Frame | null = null
        if (own && parts[index]) {
            const part = parts[index]
            const first = own.find(piece => piece.classList.contains('is-start'))
            const last = own.filter(piece => piece.classList.contains('is-end')).pop()
            const inside = (children.get(index) ?? []).map(read).filter(child => child !== null)
            const rects = own.map(piece => toEdges(piece.getBoundingClientRect()))
            frame = join([...rects, ...inside])
            const isLong = !first || first !== last
            if (isLong && isFill(part)) {
                frame = { left: frame.left - ROOM_X, top: frame.top - ROOM_Y, right: frame.right + ROOM_X, bottom: frame.bottom + ROOM_Y }
                // the box around another one leaves out a little less
                const from = toPlace(part.range[0], 1)
                const { doc } = view.state
                if (first && doc.sliceString(doc.lineAt(from).from, from).trim() !== '') {
                    const starts = inside.map(child => child.start?.bottom).filter(bottom => bottom !== undefined)
                    frame.start = { left: toEdges(first.getBoundingClientRect()).left, bottom: Math.min(readRow(from).bottom, ...starts.map(bottom => bottom - ROOM_Y)) }
                }
                const to = toPlace(part.range[1], -1)
                if (last && /[^;,\s]/.test(doc.sliceString(to, doc.lineAt(to).to))) {
                    const ends = inside.map(child => child.end?.top).filter(top => top !== undefined)
                    frame.end = { right: toEdges(last.getBoundingClientRect()).right, top: Math.max(readRow(to).top, ...ends.map(top => top + ROOM_Y)) }
                }
            }
            if (!first) frame.top = Math.min(frame.top, readRow(toPlace(part.range[0], 1)).top)
            if (!last) frame.bottom = Math.max(frame.bottom, readRow(toPlace(part.range[1], -1)).bottom)
        }
        known.set(index, frame)
        return frame
    }

    // The light on a part. One without a box keeps some room around its letters, so the parts in
    // it never touch its edge.
    const readLight = (index: number): Frame | null => {
        const frame = read(index)
        if (!frame) return null
        const [roomX, roomY] = RING_ROOMS[parts[index].look]
        return { ...frame, left: frame.left - roomX, top: frame.top - roomY, right: frame.right + roomX, bottom: frame.bottom + roomY }
    }

    // the statements inside a { }, as one piece
    const readBody = (body: Range): Frame | null => {
        const inside: Edges[] = []
        for (const index of pieces.keys()) {
            const { range } = parts[index]
            if (range[0] < body[0] || range[1] > body[1]) continue
            const frame = read(index)
            if (frame) inside.push(frame)
        }
        if (inside.length === 0) return null
        const { left, top, right, bottom } = join(inside)
        return { left: left - ROOM_X, top: top - 2, right: right + ROOM_X, bottom: bottom + 2 }
    }

    return {
        read,
        readLight,
        readBody,
        // the boxes of more than one line
        readLong: () => [...pieces].filter(([index, own]) => parts[index] && isFill(parts[index]) && own.some(piece => piece.classList.contains('code-open'))).map(([index]) => index),
    }
}

export const toBox = ({ left, top, right, bottom }: Edges): Box => ({ left, top, width: right - left, height: bottom - top })

export const holds = (frame: Frame, x: number, y: number) =>
    x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom
    && !(frame.start && y < frame.start.bottom && x < frame.start.left)
    && !(frame.end && y > frame.end.top && x > frame.end.right)

const RADIUS = 8

// The outline of a frame with round corners, for a drawing that starts at its top left.
export const toPath = ({ left, top, right, bottom, start, end }: Frame) => {
    const width = right - left
    const height = bottom - top
    const corners: [number, number][] = [
        ...(start ? [[0, start.bottom - top], [start.left - left, start.bottom - top], [start.left - left, 0]] as [number, number][] : [[0, 0]] as [number, number][]),
        [width, 0],
        ...(end ? [[width, end.top - top], [end.right - left, end.top - top], [end.right - left, height]] as [number, number][] : [[width, height]] as [number, number][]),
        [0, height],
    ]
    const steps = corners.map((corner, index) => {
        const before = corners[(index + corners.length - 1) % corners.length]
        const after = corners[(index + 1) % corners.length]
        // a place on the way from the corner to a neighbor, at most half way
        const toward = (other: [number, number]) => {
            const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1
            const share = Math.min(RADIUS, length / 2) / length
            return `${(corner[0] + (other[0] - corner[0]) * share).toFixed(1)} ${(corner[1] + (other[1] - corner[1]) * share).toFixed(1)}`
        }
        return `${index === 0 ? 'M' : 'L'}${toward(before)} Q${corner[0].toFixed(1)} ${corner[1].toFixed(1)} ${toward(after)}`
    })
    return `${steps.join(' ')} Z`
}
