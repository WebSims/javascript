import { useMemo } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { StepView, StepViews } from '@/core/stepViews'
import { RunTree } from '@/core/runTree'
import {
    CARD,
    CODE,
    CallPlace,
    Camera,
    Margins,
    Metrics,
    Origin,
    MAIN_ORIGIN,
    Place,
    Rect,
    SHELF,
    Size,
    countLines,
    fitCamera,
    getFreeWidth,
    getCardHeight,
    getFocusRect,
    getMetrics,
    getShelfSize,
    layoutCalls,
    layoutShelf,
    seePlaceFrom,
    uniteRects,
} from '@/components/stage/geometry'
import { SCROLL, getMainScript, getScriptHeight, getScrollWidth, getScrollsSize, layoutScrolls } from '@/components/stage/paper'
import { getViewRect } from '@/components/stage/sight'
import { getUsedObjects } from '@/components/stage/wires'

// The card the camera follows is never drawn bigger than this.
const MAX_CARD_SCALE = 1.3

// Memory that was kept for a function comes into view with the call that uses it, unless the
// view would get smaller than this share of what it is without.
const KEPT_VIEW_SHARE = 0.45
const KEPT_VIEW_PAD = 16

// The objects a call uses come into view with it when the view stays nearly as big as it is
// without them: at least this share of it.
const OBJECT_VIEW_SHARE = 0.8
// On a narrow screen the objects stand under the main program. They come into view with it
// while the view stays at least this big, against the main program alone.
const NARROW_OBJECT_SHARE = 0.6

// The scrolls beside the card of the main program come into view with it while the view stays at
// least this big, against the view without them.
const SCROLL_VIEW_SHARE = 0.5
// At a call, the scroll it runs comes into view too, while the view stays at least this big.
const CALLED_VIEW_SHARE = 0.42
// The card of a call comes out of its scroll when the scroll is not drawn bigger than this many
// times the card. Deeper in the run it comes out of the call.
export const MAX_SOURCE = 3
// Before the run starts there is only the scroll of the main program. It is drawn up to this
// much bigger than in the column beside its card.
const MAX_SOURCE_SCALE = 1.6

// Objects that are too far from a call for that are shown again beside its card, or under it
// on a narrow screen: a peek at them. This is the room between the card and the peek.
const PEEK_GAP = 28
// how far the frame of a peek stands out around its objects (see ObjectsShelf)
const PEEK_FRAME = 8

// The objects a call uses, shown again beside its card while it runs.
export type Peek = {
    // the call that uses the objects
    callId: number
    // the objects, by their refs, in the order they stand in
    refs: number[]
    place: Place
    rect: Rect
}

// The whole run, laid out on the canvas once. Nothing on the canvas moves while the program
// runs: only the camera does.
export type Canvas = {
    views: StepViews
    code: string
    metrics: Metrics
    maxScopeIndex: number
    tree: RunTree
    sizes: Map<number, Size>
    places: Map<number, CallPlace>
    // where the objects stand, and the room they ever take
    shelfPlace: Place
    shelfRect: Rect | null
    // The scroll of the main program: its code as it was written, which stays there for the whole run.
    sourceRect: Rect
    // where the scrolls of the functions stand, how wide all scrolls are, and the room they ever take
    scrollsPlace: Place
    scrollWidth: number
    scrollsRect: Rect | null
    // the main program with everything under and beside it
    bounds: Rect
    // the scale of the smallest card
    smallest: number
}

export const layoutCanvas = (views: StepViews, code: string, isNarrow: boolean): Canvas => {
    const metrics = getMetrics(code, isNarrow)
    const { tree, maxScopeIndex } = views
    const sizes = new Map<number, Size>()
    // Many calls run the same code: its lines are counted once.
    const lineCounts = new Map<string, number>()
    tree.calls.forEach(call => {
        const key = `${call.codeRange[0]}:${call.codeRange[1]}`
        let lineCount = lineCounts.get(key)
        if (lineCount === undefined) lineCounts.set(key, lineCount = countLines(code, call.codeRange))
        sizes.set(call.id, { width: metrics.cardWidth, height: getCardHeight(lineCount, call.cellCount, metrics) })
    })
    const rootSize = tree.rootId !== null ? sizes.get(tree.rootId) : undefined
    const shelfSize = { width: 0, height: 0 }
    for (const load of views.shelfLoads) {
        const size = getShelfSize(load.objects, load.rows)
        shelfSize.width = Math.max(shelfSize.width, size.width)
        shelfSize.height = Math.max(shelfSize.height, size.height)
    }
    const hasShelf = shelfSize.height > 0

    const scrollWidth = getScrollWidth(code, views.scrollLoads.flat())
    const sourceHeight = getScriptHeight(code, getMainScript(code), scrollWidth)
    const scrollsHeight = Math.max(0, ...views.scrollLoads.map(scrolls => getScrollsSize(code, scrolls, scrollWidth, metrics.isNarrow).height))

    const places: Map<number, CallPlace> = tree.rootId === null ? new Map() : layoutCalls(
        tree.rootId,
        id => tree.calls.get(id)?.children ?? [],
        id => {
            const size = sizes.get(id) ?? { width: metrics.cardWidth, height: 0 }
            if (id !== tree.rootId) return size
            // The calls the main program makes stand under the objects and the scrolls too: beside the main
            // program on a wide screen, under it on a narrow one.
            return {
                width: size.width,
                height: metrics.isNarrow ? size.height + (hasShelf ? SHELF.gap + shelfSize.height : 0) : Math.max(size.height, shelfSize.height, sourceHeight + (scrollsHeight > 0 ? SCROLL.between + scrollsHeight : 0)),
            }
        },
    )
    const root = tree.rootId !== null ? places.get(tree.rootId) : undefined
    const shelfPlace: Place = !root || !rootSize
        ? { x: 0, y: 0, scale: 1 }
        : metrics.isNarrow
            ? { x: root.card.x + SHELF.indent, y: root.card.y + rootSize.height + SHELF.gap, scale: 1 }
            : { x: root.card.x + rootSize.width + SHELF.gap, y: root.card.y, scale: 1 }
    const shelfRect: Rect | null = hasShelf ? { x: shelfPlace.x, y: shelfPlace.y, ...shelfSize } : null
    // The scrolls stand at the left of the main program's card, or over it on a narrow screen. The
    // one of the main program is the nearest to it: the first one, or the lowest one.
    const sourceRect: Rect = {
        ...(!root || !rootSize
            ? { x: 0, y: 0 }
            : metrics.isNarrow
                ? { x: root.card.x + (rootSize.width - scrollWidth) / 2, y: root.card.y - SCROLL.gap / 2 - sourceHeight }
                : { x: root.card.x - SCROLL.gap - scrollWidth, y: root.card.y }),
        width: scrollWidth,
        height: sourceHeight,
    }
    // Over it, the corner of the others is the lower one.
    const scrollsPlace: Place = { x: sourceRect.x, y: metrics.isNarrow ? sourceRect.y - SCROLL.between : sourceRect.y + sourceHeight + SCROLL.between, scale: 1 }
    const scrollsRect: Rect | null = scrollsHeight > 0
        ? { x: scrollsPlace.x, y: scrollsPlace.y - (metrics.isNarrow ? scrollsHeight : 0), width: scrollWidth, height: scrollsHeight }
        : null
    const rects = [...(root ? [root.box, sourceRect] : []), ...(shelfRect ? [shelfRect] : []), ...(scrollsRect ? [scrollsRect] : [])]
    let smallest = 1
    places.forEach(place => { smallest = Math.min(smallest, place.card.scale) })

    return {
        views,
        code,
        metrics,
        maxScopeIndex,
        tree,
        sizes,
        places,
        shelfPlace,
        shelfRect,
        sourceRect,
        scrollsPlace,
        scrollWidth,
        scrollsRect,
        bounds: rects.length > 0 ? uniteRects(rects) : { x: 0, y: 0, width: 1, height: 1 },
        smallest,
    }
}

// Where calls stand, looked up one by one.
export type Places = { get: (id: number) => CallPlace | undefined }

// The objects and the scrolls are drawn while they are no bigger than this, seen from the origin, and no
// further away than this many pixels. A browser can't draw what is bigger or further.
const SHELF_LIMITS = { scale: 64, reach: 1e6 }

// The canvas as it is drawn from an origin. A place is worked out when it is asked for: only
// the calls the camera sees are.
export const seeCanvasFrom = (canvas: Canvas, origin: Origin): { places: Places, shelf: Place | null, source: Place | null, scrolls: Place | null } => {
    const sourcePlace = { x: canvas.sourceRect.x, y: canvas.sourceRect.y, scale: 1 }
    if (origin === MAIN_ORIGIN) return { places: canvas.places, shelf: canvas.shelfPlace, source: sourcePlace, scrolls: canvas.scrollsPlace }
    const known = new Map<number, CallPlace>()
    const get = (id: number) => {
        const seen = known.get(id)
        if (seen) return seen
        const place = canvas.places.get(id)
        if (!place) return undefined
        const corner = seePlaceFrom({ x: place.box.x, y: place.box.y, scale: 1 }, origin)
        const moved = {
            card: seePlaceFrom(place.card, origin),
            box: { x: corner.x, y: corner.y, width: place.box.width * corner.scale, height: place.box.height * corner.scale },
        }
        known.set(id, moved)
        return moved
    }
    const seeNear = (own: Place) => {
        const place = seePlaceFrom(own, origin)
        return place.scale <= SHELF_LIMITS.scale && Math.abs(place.x) <= SHELF_LIMITS.reach && Math.abs(place.y) <= SHELF_LIMITS.reach ? place : null
    }
    return { places: { get }, shelf: seeNear(canvas.shelfPlace), source: seeNear(sourcePlace), scrolls: seeNear(canvas.scrollsPlace) }
}

// The canvas of the program in the simulator.
export const useCanvas = (isNarrow: boolean): Canvas => {
    const { stepViews, stepsCode } = useSimulatorStore()
    return useMemo(() => layoutCanvas(stepViews, stepsCode, isNarrow), [stepViews, stepsCode, isNarrow])
}

const withRolls = ({ x, y, width, height }: Rect): Rect =>
    ({ x: x - SCROLL.pad, y: y - SCROLL.pad, width: width + 2 * SCROLL.pad, height: height + 2 * SCROLL.pad })

// The room the scrolls take at a step, on the canvas: the one of the main program, and the ones
// of the functions there are.
const getScrollsRectAt = ({ code, metrics, sourceRect, scrollsPlace, scrollWidth }: Canvas, view: StepView): Rect => {
    if (view.scrolls.length === 0) return withRolls(sourceRect)
    const { width, height } = getScrollsSize(code, view.scrolls, scrollWidth, metrics.isNarrow)
    return withRolls(uniteRects([sourceRect, { x: scrollsPlace.x, y: scrollsPlace.y - (metrics.isNarrow ? height : 0), width, height }]))
}

const isWithin = (inner: Rect, outer: Rect) =>
    inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height

// Where the scroll of a function stands at a step, or the one of the main program without a
// ref. null for one that is not drawn.
export const getScrollRect = ({ code, metrics, sourceRect, scrollsPlace, scrollWidth }: Canvas, view: StepView, ref?: number): Rect | null => {
    if (ref === undefined) return sourceRect
    const position = view.scrolls.findIndex(scroll => scroll.ref === ref && !scroll.more)
    if (position < 0) return null
    const rect = layoutScrolls(code, view.scrolls, scrollWidth, metrics.isNarrow)[position]
    return { ...rect, x: rect.x + scrollsPlace.x, y: rect.y + scrollsPlace.y }
}

// Whether the card that opens at this step comes out of its scroll before the eyes of the viewer:
// the camera shows that scroll one step earlier, and not much bigger than the card.
export const isCopyInSight = (canvas: Canvas, index: number, stage: Size, margins: Margins, isFollowing = true): boolean => {
    const view = canvas.views.at(index)
    const layer = view?.layers[view.layers.length - 1]
    const place = layer && canvas.places.get(layer.id)?.card
    if (!view || !layer || layer.isScroll || !place || canvas.tree.calls.get(layer.id)?.firstStep !== index) return false
    const scroll = layer.depth === 0 || layer.fn ? getScrollRect(canvas, view, layer.fn?.ref) : null
    if (!scroll || scroll.width > MAX_SOURCE * canvas.metrics.cardWidth * place.scale) return false
    // The viewer looks around freely: the camera does not say what is seen.
    if (!isFollowing) return true
    const seen = getViewRect(getCameraAt(canvas, index - 1, stage, margins), stage, 0)
    return isWithin(scroll, seen)
}

// The camera that shows the whole run.
export const getOverview = (canvas: Canvas, stage: Size, margins: Margins) => fitCamera(canvas.bounds, stage, margins, 1.2)

// The camera that follows the run, at one step: it shows the call that is running then, all of it.
// What the whole view holds besides the card: a peek at the objects the call uses, or, on a
// narrow screen, the objects under the main program that the step made, changed or cut loose.
type Found = { peek?: Peek, written?: Rect }

// `found` is filled in with what the view holds.
const getWholeCameraAt = (canvas: Canvas, index: number, stage: Size, margins: Margins, found?: Found): Camera => {
    const { tree, views, metrics, shelfRect, shelfPlace } = canvas
    const view = views.at(index)
    const layer = view?.layers[view.layers.length - 1]
    const activeId = layer?.id ?? tree.rootId
    const call = activeId !== null ? tree.calls.get(activeId) : undefined
    const place = call && canvas.places.get(call.id)?.card
    const size = call && canvas.sizes.get(call.id)
    // Before the run starts, the scroll of the main program is all there is.
    if (layer?.isScroll) return fitCamera(withRolls(canvas.sourceRect), stage, margins, MAX_SOURCE_SCALE)
    if (!view || !call || !place || !size) return getOverview(canvas, stage, margins)

    // The calls it made come into view under it once the first of them has been made.
    const hasCalls = call.children.some(id => (tree.calls.get(id)?.firstStep ?? Infinity) <= index)
    // On a narrow screen the card keeps its size: the calls show as far as there is room.
    const alone = getFocusRect(place, size, call.parentId !== null, hasCalls && !metrics.isNarrow)
    const maxZoom = MAX_CARD_SCALE / place.scale

    const rectOf = (id: number): Rect[] => {
        const card = canvas.places.get(id)?.card
        const cardSize = canvas.sizes.get(id)
        if (!card || !cardSize) return []
        const pad = KEPT_VIEW_PAD * card.scale
        return [{ x: card.x - pad, y: card.y - pad, width: cardSize.width * card.scale + 2 * pad, height: cardSize.height * card.scale + 2 * pad }]
    }

    // Three lines of the card the camera follows, around the line that starts at `offset`.
    // Long code shows a page of its lines: the page with the line in focus. So where a line
    // stands is only known for the line in focus (`isFocus`).
    const linesAt = (offset: number, isFocus = false): Rect => {
        const lineCount = countLines(canvas.code, call.codeRange)
        const lineIndex = countLines(canvas.code, [call.codeRange[0], offset]) - 1
        if (lineCount > CODE.maxLines && !isFocus) return alone
        // the first line of the page, as pageLines picks it
        const page = CODE.maxLines - 2
        const first = Math.max(0, Math.min(Math.floor(lineIndex / page) * page, lineCount - CODE.maxLines))
        return {
            ...alone,
            y: place.y + (CARD.header + CARD.pad + CODE.padY + (lineIndex - first - 1) * metrics.line) * place.scale,
            height: 3 * metrics.line * place.scale,
        }
    }

    // A call closes and its memory stays alive: that is where to look. The view holds the card
    // that closes and the line its answer goes back to, not all of the caller's card.
    const closing = view.leaving?.keptFor ? tree.calls.get(view.leaving.id) : undefined
    if (closing?.site) {
        // The card that closes is the one to read, so it may be as big as the card the camera follows.
        const closingScale = canvas.places.get(closing.id)?.card.scale ?? place.scale
        return fitCamera(uniteRects([linesAt(closing.site[0]), ...rectOf(closing.id)]), stage, margins, MAX_CARD_SCALE / closingScale)
    }

    // A call pauses: the view holds its card, with the yield it stopped at, and the line its
    // value goes to. Not when the two are so far apart that neither could be read.
    const earlier = view.paused.size > 0 ? views.at(index - 1) : undefined
    const pausing = earlier && [...view.paused.keys()].find(id => !earlier.paused.has(id))
    if (pausing !== undefined && layer?.focus) {
        const pausedScale = canvas.places.get(pausing)?.card.scale ?? place.scale
        const both = fitCamera(uniteRects([linesAt(layer.focus[0], true), ...rectOf(pausing)]), stage, margins, MAX_CARD_SCALE / pausedScale)
        if (both.zoom >= fitCamera(alone, stage, margins, maxZoom).zoom * KEPT_VIEW_SHARE) return both
    }

    // A call that uses memory kept from a call that is over has that call in view too.
    const keptRects = (layer?.uses ?? []).flatMap(rectOf)
    const wide = keptRects.length > 0 ? uniteRects([alone, ...keptRects]) : alone
    const isNear = fitCamera(wide, stage, margins, maxZoom).zoom >= fitCamera(alone, stage, margins, maxZoom).zoom * KEPT_VIEW_SHARE
    const own = isNear ? wide : alone

    // The scrolls belong in the view of the main program: all of them, or else its own scroll. On
    // a narrow screen they stand over it, out of the way of the code: there they come into view
    // when the card opens out of its scroll, and when one is made or thrown away.
    const papers = call.parentId === null ? [getScrollsRectAt(canvas, view), withRolls(canvas.sourceRect)] : []
    const withPapers = (rect: Rect): Rect => {
        const least = fitCamera(rect, stage, margins, maxZoom).zoom * SCROLL_VIEW_SHARE
        return papers.map(paper => uniteRects([rect, paper])).find(both => fitCamera(both, stage, margins, maxZoom).zoom >= least) ?? rect
    }
    if (metrics.isNarrow && papers.length > 0) {
        const old = new Set((views.at(index - 1)?.scrolls ?? []).map(scroll => scroll.ref))
        const isAbout = index === call.firstStep || view.scrolls.some(scroll => scroll.isLoose || !old.has(scroll.ref))
        const both = withPapers(alone)
        if (isAbout && both !== alone) return fitCamera(both, stage, margins, maxZoom)
    }

    // The objects come into view with the first of them: until then the main program is alone.
    if (!metrics.isNarrow && (!shelfRect || view.objects.length === 0)) return fitCamera(withPapers(own), stage, margins, maxZoom)
    if (!shelfRect || view.objects.length === 0) {
        const close = fitCamera(own, stage, margins, maxZoom)
        if (!metrics.isNarrow || !hasCalls || own !== alone) return close
        // The room that is left under the card shows the top of the calls it made.
        const room = (stage.height - margins.top - margins.bottom) / close.zoom
        const withCalls = getFocusRect(place, size, call.parentId !== null, true).height - alone.height
        return fitCamera({ ...alone, height: Math.min(Math.max(alone.height, room), alone.height + withCalls) }, stage, margins, maxZoom)
    }
    const objects = layoutShelf(view.objects)

    // A call has the objects in view that it reads or changes while it runs: a value that flies
    // to an object, or comes from one, stays on the screen. They are in view from its first step
    // to its last, so the camera does not go back and forth.
    if (call.parentId !== null) {
        const used = call.objects
        const touched = used ? view.objects.flatMap((object, position) => used.has(object.ref) ? [position] : []) : []
        const close = fitCamera(own, stage, margins, maxZoom)
        if (touched.length === 0) return close
        const rects = touched.map(position => ({ ...objects[position], x: objects[position].x + shelfPlace.x, y: objects[position].y + shelfPlace.y }))
        const both = fitCamera(uniteRects([own, ...rects]), stage, margins, maxZoom)
        if (both.zoom >= fitCamera(alone, stage, margins, maxZoom).zoom * OBJECT_VIEW_SHARE) return both
        // They are too far away to read the card with them in view, so the call gets a peek at
        // them: beside its card, or under it on a narrow screen. Not once it has made calls
        // there, which stand under it too.
        if (metrics.isNarrow && hasCalls) return close
        const near = touched.map(position => view.objects[position])
        const last = layoutShelf(near)[near.length - 1]
        const corner = metrics.isNarrow
            ? { x: place.x + SHELF.indent * place.scale, y: place.y + (size.height + PEEK_GAP) * place.scale }
            : { x: place.x + (size.width + PEEK_GAP) * place.scale, y: place.y }
        const peek: Peek = {
            callId: call.id,
            refs: near.map(object => object.ref),
            place: { ...corner, scale: place.scale },
            // with the frame around it
            rect: {
                x: corner.x - PEEK_FRAME * place.scale,
                y: corner.y - PEEK_FRAME * place.scale,
                width: (SHELF.width + 2 * PEEK_FRAME) * place.scale,
                height: (last.y + last.height + 2 * PEEK_FRAME) * place.scale,
            },
        }
        if (found) found.peek = peek
        return fitCamera(uniteRects([own, peek.rect]), stage, margins, maxZoom)
    }

    // The objects stand beside the main program and belong in its view: the ones there are now,
    // so the view is no smaller than they need.
    if (!metrics.isNarrow) {
        const last = objects[objects.length - 1]
        return fitCamera(withPapers(uniteRects([own, { ...shelfRect, height: last.y + last.height }])), stage, margins, maxZoom)
    }

    // On a narrow screen they stand under it. The ones this step made, changed, reads or cuts
    // loose come into view, and so does as much of the others as there is room for.
    // how many rows each object had one step earlier: a row that is gone is a change too
    // (a row that was leaving then is not one of them: the step before was the one that took it)
    const before = new Map((views.at(index - 1)?.objects ?? []).map(object => [object.ref, object.entries.filter(entry => !entry.isLeaving).length]))
    const used = getUsedObjects(view)
    const isWritten = (position: number) => {
        const object = view.objects[position]
        const rows = before.get(object.ref)
        return rows === undefined || rows > object.entries.length || !!object.isCut || object.entries.some(entry => entry.changed || entry.isLeaving)
    }
    const onCanvas = (rect: Rect) => ({ ...rect, x: rect.x + shelfPlace.x, y: rect.y + shelfPlace.y })
    const touched = objects.filter((_, position) => isWritten(position) || used.has(view.objects[position].ref)).map(onCanvas)
    const bottom = shelfRect.y + shelfRect.height
    // from `top` down: the objects in `rects`, and what else there is room for
    const fitDown = (top: Rect, rects: Rect[]) => {
        const rect = uniteRects([top, ...rects])
        const zoom = Math.min(maxZoom, getFreeWidth(stage, margins) / rect.width)
        const room = (stage.height - margins.top - margins.bottom) / zoom
        return fitCamera({ ...rect, height: Math.min(Math.max(rect.height, room), bottom - rect.y) }, stage, margins, maxZoom)
    }
    const changed = objects.filter((_, position) => isWritten(position)).map(onCanvas)
    if (found && changed.length > 0) found.written = uniteRects(changed)
    const whole = fitDown(own, touched)
    const smallest = fitCamera(alone, stage, margins, maxZoom).zoom * NARROW_OBJECT_SHARE
    if (touched.length === 0 || whole.zoom >= smallest) return whole
    // The objects of the step stand too far under the card to read its code with them in view.
    // Then the view starts at the line that runs: that line, memory and the objects. And when
    // even that is too much, the card stays in view and the objects wait under it.
    const part = layer?.focus ? fitDown({ ...linesAt(layer.focus[0], true), x: own.x, width: own.width }, touched) : null
    if (part && part.zoom >= smallest) return part
    const stay = fitDown(own, [])
    // But a step that makes or changes an object is about that object. The view goes down to
    // it, as big as the card was: the object, and what stands over it as far as there is room.
    if (changed.length === 0) return stay
    const low = uniteRects(changed)
    const pad = KEPT_VIEW_PAD * place.scale
    const room = (stage.height - margins.top - margins.bottom) / stay.zoom
    const end = Math.min(bottom, low.y + low.height + pad)
    const start = low.height + 2 * pad > room ? low.y - pad : Math.max(own.y, end - room)
    return fitCamera({ x: own.x, y: start, width: own.width, height: room }, stage, margins, maxZoom)
}

// The peek at the objects the running call uses, when the camera that follows the run shows one
// at this step.
export const getPeekAt = (canvas: Canvas, index: number, stage: Size, margins: Margins): Peek | null => {
    const found: Found = {}
    getWholeCameraAt(canvas, index, stage, margins, found)
    return found.peek ?? null
}

// The step that calls a function is about two things: the call and the scroll it runs. The camera
// shows both, unless that makes the card too small to follow.
const getCalledCamera = (canvas: Canvas, view: StepView, whole: Camera, found: Found, stage: Size, margins: Margins): Camera | null => {
    const { calling } = view
    const place = calling && canvas.places.get(calling.layerId)?.card
    const size = calling && canvas.sizes.get(calling.layerId)
    const scroll = calling && getScrollRect(canvas, view, calling.ref)
    if (!place || !size || !scroll) return null
    const card = { x: place.x, y: place.y, width: size.width * place.scale, height: size.height * place.scale }
    const seen = getViewRect(whole, stage, 0)
    if (isWithin(scroll, seen)) return null
    const both = fitCamera(uniteRects([card, withRolls(scroll), ...(found.peek ? [found.peek.rect] : [])]), stage, margins, whole.zoom)
    return both.zoom >= whole.zoom * CALLED_VIEW_SHARE ? both : null
}

// The camera that follows the run, at one step. It shows the call that is running then. On a
// short screen that can come out too small to read. With `margins.minFont` the camera then shows
// a part of it, with the code big enough to read: from the line before the one that runs, down
// to the memory under the code, as far as the screen goes. A step that makes or changes an
// object under the card is about that object: then the part ends under the object.
export const getCameraAt = (canvas: Canvas, index: number, stage: Size, margins: Margins): Camera => {
    const found: Found = {}
    const whole = getWholeCameraAt(canvas, index, stage, margins, found)
    const view = canvas.views.at(index)
    const called = view?.calling && getCalledCamera(canvas, view, whole, found, stage, margins)
    if (called) return called
    const layer = view?.layers[view.layers.length - 1]
    const call = layer && canvas.tree.calls.get(layer.id)
    const place = call && canvas.places.get(call.id)?.card
    const size = call && canvas.sizes.get(call.id)
    if (!margins.minFont || !layer || layer.isScroll || !call || !place || !size) return whole

    const { metrics } = canvas
    const widest = getFreeWidth(stage, margins) / (size.width * place.scale)
    // The whole view can hold something beside the card, like memory that is kept: then the
    // card is not in the middle, and it still has to fit from side to side.
    const reach = Math.max(whole.x - place.x, place.x + size.width * place.scale - whole.x)
    const zoom = Math.min(margins.minFont / (metrics.font * place.scale), widest, getFreeWidth(stage, margins) / (2 * reach))
    if (whole.zoom >= zoom) return whole

    // What the whole view shows, from top to bottom, and how much of that fits when it is readable.
    const free = Math.max(1, stage.height - margins.top - margins.bottom)
    const shift = (margins.top - margins.bottom) / 2
    const top = whole.y + (shift - free / 2) / whole.zoom
    const bottom = top + free / whole.zoom
    const room = free / zoom

    // Where the line that runs stands on its card: see `linesAt` above.
    const lineCount = countLines(canvas.code, call.codeRange)
    const lineIndex = countLines(canvas.code, [call.codeRange[0], layer.focus?.[0] ?? layer.lineRange?.[0] ?? call.codeRange[0]]) - 1
    const page = CODE.maxLines - 2
    const first = Math.max(0, Math.min(Math.floor(lineIndex / page) * page, lineCount - CODE.maxLines))
    const lineTop = place.y + (CARD.header + CARD.pad + CODE.padY + (lineIndex - first) * metrics.line) * place.scale

    // As low as it can be with the line before still in view: what is under the code, like
    // memory, is worth more than the lines that have run. A whole view that starts under the
    // line went down to an object the step is about: then the low end of it is the part to see.
    const lineBefore = lineTop - metrics.line * place.scale
    if (lineBefore < top - metrics.line * place.scale) return { x: whole.x, y: bottom - room / 2 - shift / zoom, zoom }
    let from = Math.max(top, Math.min(lineBefore, bottom - room))
    const { written } = found
    if (written) {
        // the object, and over it as much as there is room for: memory, and the last lines
        const pad = KEPT_VIEW_PAD * place.scale
        const end = written.y + written.height + pad
        if (end > from + room) from = written.height + 2 * pad > room ? written.y - pad : end - room
    }
    return { x: whole.x, y: from + room / 2 - shift / zoom, zoom }
}
