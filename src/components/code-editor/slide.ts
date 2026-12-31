// When the parts are drawn anew, room opens around some letters and closes around others. Here
// the text, its boxes and the line numbers slide to their new places, instead of jumping there.
// The browser animates them (`element.animate`), so the elements of the text, which belong to
// the editor, get no new attributes: the editor would draw them again.
import type { EditorView } from '@codemirror/view'
import type { Outline } from '@/components/code-view/outline'
import { isMotionReduced } from '@/components/stage/motion'
import { getBoxes } from './boxes'
import type { Frame } from './frames'

export const SLIDE = 280
const TIMING: KeyframeAnimationOptions = { duration: SLIDE, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' }

const ROOMS = ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'marginLeft', 'marginRight', 'backgroundColor'] as const
type Rooms = Record<typeof ROOMS[number], string>
const CLOSED: Rooms = { paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px', marginLeft: '0px', marginRight: '0px', backgroundColor: 'transparent' }

const readRooms = (element: Element): Rooms => {
    const style = getComputedStyle(element)
    return Object.fromEntries(ROOMS.map(name => [name, style[name]])) as Rooms
}

type Known = { to: number, index: number }

// Which part of now is which part of before: the same kind of code from the same place on. Of
// more than one, like the sums in `a + b + c`, it is the one that ends closest.
export const matchParts = (before: Outline, after: Outline, toPlace: (place: number, side: 1 | -1) => number) => {
    const known = new Map<string, Known[]>()
    before.parts.forEach(({ type, range }, index) => {
        const part = { to: toPlace(range[1], 1), index }
        // text typed right at the start can stand before the part, or be its new beginning
        for (const from of new Set([toPlace(range[0], 1), toPlace(range[0], -1)])) {
            const key = `${type} ${from}`
            const same = known.get(key)
            if (same) same.push(part)
            else known.set(key, [part])
        }
    })
    const taken = new Set<number>()
    return after.parts.map(({ type, range }) => {
        const same = (known.get(`${type} ${range[0]}`) ?? []).filter(({ index }) => !taken.has(index))
        if (same.length === 0) return null
        const { index } = same.reduce((best, part) => (Math.abs(part.to - range[1]) < Math.abs(best.to - range[1]) ? part : best))
        taken.add(index)
        return index
    })
}

const readPieces = (view: EditorView) => {
    const pieces = new Map<string, HTMLElement>()
    const counts = new Map<string, number>()
    view.contentDOM.querySelectorAll<HTMLElement>('[data-part]').forEach(element => {
        const index = element.dataset.part as string
        const count = counts.get(index) ?? 0
        counts.set(index, count + 1)
        pieces.set(`${index} ${count}`, element)
    })
    return pieces
}

const readLines = (view: EditorView) => [...view.contentDOM.querySelectorAll<HTMLElement>('.cm-line')].map(element => ({ element, number: view.state.doc.lineAt(view.posAtDOM(element)).number }))
const readNumbers = (view: EditorView) => new Map([...view.dom.querySelectorAll<HTMLElement>('.cm-lineNumbers .cm-gutterElement')].filter(element => element.style.visibility !== 'hidden').map(element => [element.textContent, element]))
const readCaret = (view: EditorView) => view.dom.querySelector<HTMLElement>('.cm-cursor-primary')

const mix = (from: number, to: number, share: number) => from + (to - from) * share
const mixFrames = (from: Frame, to: Frame, share: number): Frame => ({
    left: mix(from.left, to.left, share),
    top: mix(from.top, to.top, share),
    right: mix(from.right, to.right, share),
    bottom: mix(from.bottom, to.bottom, share),
    ...(to.start ? { start: from.start ? { left: mix(from.start.left, to.start.left, share), bottom: mix(from.start.bottom, to.start.bottom, share) } : to.start } : {}),
    ...(to.end ? { end: from.end ? { right: mix(from.end.right, to.end.right, share), top: mix(from.end.top, to.end.top, share) } : to.end } : {}),
})

type Long = { index: number, frame: Frame }

type SlideOptions = {
    outline: Outline
    // behind the text, where a box that is gone fades away
    layer: HTMLElement
    // draws the new parts
    draw: () => void
    // the boxes of more than one line, which are drawn apart from the text
    readLong: () => Long[]
    // told where these boxes are on their way, and null at the end
    onLong: (frames: Map<number, Frame> | null) => void
}

// Draws the new parts and lets everything slide there from where it is. Returns how to end it early.
export const slideTo = (view: EditorView, { outline, layer, draw, readLong, onLong }: SlideOptions): (() => void) | null => {
    if (isMotionReduced() || typeof view.contentDOM.animate !== 'function') {
        draw()
        return null
    }
    const { from: top, to: end } = view.viewport
    const starts = [...outline.parts.filter(part => part.look === 'leaf').map(part => part.range), ...outline.signs.map(sign => sign.range)]
        .map(([from]) => from)
        .filter(from => from >= top && from <= end)
    // only the distance from the start of its line: a line itself never moves sideways
    const readPlaces = () => new Map(starts.map(place => [place, view.coordsAtPos(place, 1)?.left ?? null]))

    // before
    const old = getBoxes(view.state)
    const matches = old ? matchParts(old.outline, outline, (place, side) => (old.since ? old.since.mapPos(place, side) : place)) : []
    const oldPlaces = readPlaces()
    const oldPieces = readPieces(view)
    const oldEnds = new Map([...oldPieces].map(([key, element]) => [key, element.getBoundingClientRect().right]))
    const oldRooms = new Map([...oldPieces].map(([key, element]) => [key, readRooms(element)]))
    const origin = layer.getBoundingClientRect()
    const gone = [...oldPieces].filter(([key, element]) => element.classList.contains('code-fill') && !matches.includes(Number(key.split(' ')[0]))).map(([key, element]) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        const ghost = document.createElement('div')
        ghost.className = 'pointer-events-none absolute -z-20 rounded-lg'
        Object.assign(ghost.style, { left: `${left - origin.left}px`, top: `${top - origin.top}px`, width: `${width}px`, height: `${height}px`, backgroundColor: oldRooms.get(key)?.backgroundColor })
        return ghost
    })
    const oldLines = new Map(readLines(view).map(({ element, number }) => [number, getComputedStyle(element).lineHeight]))
    const oldNumbers = new Map([...readNumbers(view)].map(([number, element]) => [number, getComputedStyle(element).height]))
    const oldCaret = readCaret(view)?.getBoundingClientRect()
    const oldLong = new Map(readLong().map(({ index, frame }) => [index, frame]))

    draw()
    // asking for a place makes the editor lay out its lines now, so it knows their last heights
    view.coordsAtPos(top)

    // after
    const slides: Animation[] = []
    const slide = (element: Element, from: Keyframe, to: Keyframe) => {
        const animation = element.animate([from, to], TIMING)
        animation.pause()
        slides.push(animation)
    }
    layer.append(...gone)
    gone.forEach(ghost => slide(ghost, { opacity: 1 }, { opacity: 0 }))
    const caret = readCaret(view)
    const newCaret = caret?.getBoundingClientRect()
    const numbers = [...readNumbers(view)].map(([number, element]) => ({ element, from: oldNumbers.get(number), to: getComputedStyle(element).height }))
    const lines = readLines(view).map(({ element, number }) => ({ element, from: oldLines.get(number), to: getComputedStyle(element).lineHeight }))
    const pieces = [...readPieces(view)].map(([key, element]) => {
        const [index, count] = key.split(' ')
        const match = `${matches[Number(index)] ?? ''} ${count}`
        return { element, match, from: oldRooms.get(match) ?? CLOSED, to: readRooms(element) }
    })
    for (const { element, from, to } of [...numbers, ...lines]) {
        if (from === undefined || from === to) continue
        const name = element.classList.contains('cm-line') ? 'lineHeight' : 'height'
        slide(element, { [name]: from }, { [name]: to })
    }
    for (const { element, from, to } of pieces) {
        const changed = ROOMS.filter(name => from[name] !== to[name])
        if (changed.length > 0) slide(element, Object.fromEntries(changed.map(name => [name, from[name]])), Object.fromEntries(changed.map(name => [name, to[name]])))
    }

    // The room of a box that is gone closes too: it is what still parts a sign from its old place.
    const nowPlaces = readPlaces()
    let line: Element | null = null
    let shift = 0
    const rest: { sign: Element, room: number }[] = []
    view.contentDOM.querySelectorAll<HTMLElement>('[data-sign]').forEach(sign => {
        const own = sign.closest('.cm-line')
        if (own !== line) shift = 0
        line = own
        const place = view.posAtDOM(sign)
        const from = oldPlaces.get(place)
        const now = nowPlaces.get(place)
        if (from == null || now == null) return
        const room = from - now - shift
        shift += room
        if (Math.abs(room) > 0.5) rest.push({ sign, room })
    })
    for (const { sign, room } of rest) slide(sign, { marginLeft: `${room}px` }, { marginLeft: '0px' })
    // So does the room at the end of an outer box, where no sign follows.
    const ends = pieces.flatMap(({ element, match, from, to }) => {
        const end = oldEnds.get(match)
        if (end === undefined || !element.classList.contains('code-fill') || element.parentElement?.closest('.code-fill')) return []
        const room = end - element.getBoundingClientRect().right
        return Math.abs(room) > 0.5 ? [{ element, from: Math.max(0, parseFloat(from.paddingRight) + room), to: to.paddingRight }] : []
    })
    for (const { element, from, to } of ends) slide(element, { paddingRight: `${from}px` }, { paddingRight: to })
    if (caret && oldCaret && newCaret && (oldCaret.left !== newCaret.left || oldCaret.top !== newCaret.top)) {
        slide(caret, { transform: `translate(${oldCaret.left - newCaret.left}px, ${oldCaret.top - newCaret.top}px)` }, { transform: 'none' })
    }
    if (slides.length === 0) return null

    const long = readLong().flatMap(({ index, frame }) => {
        const match = matches[index]
        const from = match == null ? undefined : oldLong.get(match)
        return from ? [{ index, from, to: frame }] : []
    })
    let frame = 0
    const follow = () => {
        const share = slides[0].effect?.getComputedTiming().progress
        if (share == null) return stop()
        if (long.length > 0) onLong(new Map(long.map(({ index, from, to }) => [index, mixFrames(from, to, share)])))
        frame = requestAnimationFrame(follow)
    }
    const stop = () => {
        cancelAnimationFrame(frame)
        slides.forEach(animation => animation.cancel())
        gone.forEach(ghost => ghost.remove())
        onLong(null)
    }
    slides.forEach(animation => animation.play())
    onLong(new Map())
    follow()
    return stop
}
