import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Anchor, Layer, Shown, StepView, StepViews } from '@/core/stepViews'
import { findLayer, getCallAt } from '@/core/runTree'
import { CARD, Detour, Metrics, Place, Point, Range, Rect, Size, TREE, canDraw, findDetours, routeAnswer, routeCallLine, routeThrow, toRoundedPath } from '@/components/stage/geometry'
import { MAX_SOURCE, Places } from '@/components/stage/canvas'
import { Box, getAnchorBox, getBoxWithin, getFocusBox, getLastLineBox } from '@/components/stage/anchors'
import { COPY, EASING, Film, StageMotion, StageMotionContext, TIMING, pressPlay } from '@/components/stage/motion'
import { OVER_COLOR, getKeptColor, getLayerColor } from '@/components/stage/colors'
import { Sight } from '@/components/stage/sight'
import LayerCard, { FarCard } from '@/components/stage/LayerCard'
import ObjectsShelf from '@/components/stage/ObjectsShelf'
import Press, { Pressed } from '@/components/stage/Press'
import ScrollShelf, { MainScroll } from '@/components/stage/ScrollShelf'
import { Packet, Pulses, Route, Spot } from '@/components/stage/Flights'
import { CallLine, CallLines, CallStems, PointedLinks } from '@/components/stage/Links'
import { PAPERS, getAround, getMainScript, getScriptHeight, layoutScrolls, routePress } from '@/components/stage/paper'
import { usePointed, usePointedLinks } from '@/components/stage/usePointedLinks'

type SceneProps = {
    // The step on the canvas.
    view: StepView
    // Given with `film` while the canvas shows the change from the step before to `view`.
    before: StepView | null
    // The film of that change. Every part of the scene adds its movements to it; whoever made
    // the film decides which moment of it shows. null when the canvas stands still.
    film: Film | null
    code: string
    metrics: Metrics
    // the views of the run that `view` is a step of
    views: StepViews
    // The calls the camera can see, and how big. Only they are drawn, and the calls the step is about.
    sight: Sight
    // where every call of the run stands on the canvas, and how big its card is
    places: Places
    sizes: Map<number, Size>
    // where the objects stand, or null when they are too far away to draw
    shelf: Place | null
    // Where the scroll of the main program stands, and the scrolls of the functions, and how wide
    // they are. null when they are too far away to draw.
    source: Place | null
    scrolls: Place | null
    scrollWidth: number
    // The objects the running call uses, shown again beside its card, and where. `isNew` when
    // the peek comes with this step.
    peek: { callId: number, refs: number[], isNew: boolean, place: Place } | null
    maxScopeIndex: number
    // The whole run is in view: the lines of the calls that are over show too, as a map of the run.
    isOverview: boolean
    // The card that opens in this step comes out of its scroll, which the camera shows, or the one
    // that this step calls will. It is not so when the scroll is too far away: then the card
    // comes out of its call, and no way leads to the scroll.
    isCopyInSight: boolean
}

// What is read from the laid out cards: positions that depend on the text in them.
type Measured = {
    film: Film | null
    routes: Route[]
    // the play button the step presses
    pressed: Pressed | null
    // For every call that is drawn, where it is written in its caller's code. It is read from
    // the caller's card, and kept for as long as the call is drawn, because that card is not
    // always drawn.
    sites: Map<number, Site>
    // the run and the sizes the sites were read for
    views: StepViews
    metrics: Metrics
}

// Where a call is written in its caller's code: the middle of the call and how wide it is, in
// the caller's own pixels.
type Site = Point & {
    width: number
    // The caller shows another page of its code now: the call is not on it. The line still
    // leaves the card under where the call was, but no bar marks a line of code.
    isOffPage?: boolean
}

const NO_SITES = new Map<number, Site>()
// how thick the line of a call is, on a card drawn at its full size
const CALL_LINE_WIDTH = 5
// where the play button is on a spirit, in parts of its size (see Sigil.tsx)
const PLAY = { x: 0.86, y: 0.81, radius: 0.24 }
// how much bigger than its scroll a copy gets as it rises from it
const RISE = 1.12

type LayerColor = ReturnType<typeof getLayerColor>

// A call on the canvas: with its whole card, or as it looks from far away.
type DrawnCall = {
    id: number
    place: Place
    height: number
    color: LayerColor
    far: { title: string, result?: Shown, isBare: boolean, width: number } | null
    card: {
        layer: Layer
        previous: Layer | null
        marks: Range[]
        caller: { layer: Layer, marks: Range[] } | null
        isOver: boolean
        was: { hadCaller: boolean, isOver: boolean } | null
        opening: 'scroll' | 'call' | null
        calling: string | null
        called: string | null
        // whether the call is on the stack in this step, or was at its start
        isActive: boolean
    } | null
}

// A call with its caller, as far as the line between them needs to know.
type Pair = {
    id: number
    parentId: number
    place: Place
    size: Size
    callerPlace: Place
    callerSize: Size
    // whether the card, or the caller's, has stepped back because its call is over
    isBack: boolean
    isCallerBack: boolean
    // the gaps the line goes through, when rows of other calls stand between the two
    via: Detour[]
}

// Where something on a card that has stepped back is drawn: closer to the card's middle.
const stepBack = (value: number, length: number, isBack: boolean) => isBack ? length / 2 + (value - length / 2) * CARD.stepBack : value

// The ends of the line of a call, on the canvas. `site` is where the call is written, when that
// is known; `row` is how tall a line of code is.
const getEnds = ({ place, size, callerPlace, callerSize, isBack, isCallerBack }: Pair, site: Site | undefined, row: number) => {
    const onCaller = (x: number, y: number): Point => ({
        x: callerPlace.x + stepBack(x, callerSize.width, isCallerBack) * callerPlace.scale,
        y: callerPlace.y + stepBack(y, callerSize.height, isCallerBack) * callerPlace.scale,
    })
    return {
        // Under the call as it is written, or under the middle of the caller's card until that is
        // known: at the lower edge of the card, which the line runs over.
        from: {
            ...onCaller(site?.x ?? callerSize.width / 2, callerSize.height),
            foot: CARD.pad * (isCallerBack ? CARD.stepBack : 1) * callerPlace.scale,
        },
        // the top of the call's own card
        to: { x: place.x + (size.width / 2) * place.scale, y: place.y + stepBack(0, size.height, isBack) * place.scale },
        // the edge of the band behind the line of code the call is written on
        top: site && !site.isOffPage ? onCaller(site.x, site.y + row / 2 - 1).y : null,
    }
}

// Whether the browser can move a line by its path.
const canMovePaths = () => typeof CSS !== 'undefined' && CSS.supports('d', 'path("M 0 0")')

// For a card that has no part in the step: nothing on it moves.
const STILL: StageMotion = { film: null, land: 0, targets: [] }
const NO_MARKS: Range[] = []

// The call that waits for the answer of a call: the one right under it on the stack. Its line
// stands on the card's tab for as long as it waits. Mostly that is the call that made this one.
// A call that paused can be woken up from anywhere, and then the one that woke it up waits.
const getWaiter = (id: number, at: StepView): Layer | null => {
    const position = at.layers.findIndex(layer => layer.id === id)
    const under = position > 0 ? at.layers[position - 1] : null
    return under && under.status === 'waiting' ? under : null
}

// A call is over once it is neither on the stack nor paused.
const isOverAt = (id: number, at: StepView) => !findLayer(at, id) && !at.paused.has(id)

// Everything that stands on the canvas: the calls made so far that the camera can see, the lines
// between them, the objects, and the values that fly. The lines from links to objects show only
// where the pointer is.
const Scene: React.FC<SceneProps> = ({ view, before, film, code, metrics, views, sight, places, sizes, shelf, source, scrolls, scrollWidth, peek, maxScopeIndex, isOverview, isCopyInSight }) => {
    const { tree } = views
    const sceneRef = useRef<HTMLDivElement>(null)
    const [measured, setMeasured] = useState<Measured | null>(null)
    // Nothing moves without both the film and the step it starts from.
    const start = film ? before : null
    // the film that has the movements of the scene already
    const openedRef = useRef<Film | null>(null)
    // The kept memory under the pointer, by its number: its variables and the functions that
    // can use them light up together, wherever they stand.
    const { pointed: keptItem, pointers: keptPointers } = usePointed('[data-kept], [data-keeps], [data-kept-panel]')
    const pointedKept = keptItem?.dataset.kept ?? keptItem?.dataset.keeps ?? keptItem?.dataset.keptPanel
    // The card under the pointer: when its call is over, its line shows for as long.
    const { pointed: card, pointers: cardPointers } = usePointed('[data-layer], [data-far]')
    const pointedCall = card ? Number(card.dataset.layer ?? card.dataset.far) : null

    const sites = measured && measured.views === views && measured.metrics === metrics ? measured.sites : NO_SITES

    // One colour for every depth of scopes, made once: a card that gets the same colour again is not drawn again.
    const colors = useMemo(() => {
        const known = Array.from({ length: maxScopeIndex + 1 }, (_, scopeIndex) => getLayerColor(scopeIndex, maxScopeIndex))
        return (scopeIndex: number) => known[scopeIndex] ?? getLayerColor(scopeIndex, maxScopeIndex)
    }, [maxScopeIndex])

    // The calls that are drawn at this step, oldest first, and how. `active` are the calls that
    // are on the stack in this step or were at its start: only on their cards something can change.
    const { shown, active } = useMemo(() => {
        const details = new Map(sight)
        const active = new Set<number>()
        for (const moment of start ? [view, start] : [view]) {
            moment.layers.forEach(layer => active.add(layer.id))
            // The call that runs and its caller always have their cards: values fly between them.
            moment.layers.slice(-2).forEach(layer => details.set(layer.id, 'card'))
        }
        for (const flight of view.flights) {
            if (flight.from.place !== 'object') details.set(flight.from.layerId, 'card')
            if (flight.to.place !== 'object') details.set(flight.to.layerId, 'card')
        }
        // So has a call that closes.
        if (view.leaving) details.set(view.leaving.id, 'card')
        for (const flight of view.flights) {
            if (flight.from.place !== 'object') active.add(flight.from.layerId)
            if (flight.to.place !== 'object') active.add(flight.to.layerId)
        }
        // So can the memory that a call left behind for a function, when it is used or changes.
        // And the card of a call that has paused, when its memory changes.
        for (const moment of start ? [view, start] : []) {
            const other = moment === view ? start : view
            moment.kept.forEach((kept, id) => {
                if (other?.kept.get(id) !== kept) active.add(id)
            })
            moment.paused.forEach((layer, id) => {
                if (other?.paused.get(id) !== layer) active.add(id)
            })
        }
        const shown = [...details]
            .sort((a, b) => a[0] - b[0])
            .flatMap(([id, detail]) => {
                const call = tree.calls.get(id)
                const place = places.get(id)?.card
                const size = sizes.get(id)
                return call && call.firstStep <= view.index && place && size && canDraw(place, size) ? [{ call, detail, place, size }] : []
            })
        return { shown, active }
    }, [sight, view, start, tree, places, sizes])

    const drawn = useMemo(() => {
        const anchors = view.flights.flatMap(flight => [flight.from, flight.to])
        const marksOf = (id: number) => {
            const marks = anchors.flatMap(anchor => anchor.layerId === id && 'range' in anchor ? [anchor.range] : [])
            return marks.length > 0 ? marks : NO_MARKS
        }

        return shown.flatMap(({ call, detail, place, size }): DrawnCall[] => {
            const { id } = call
            // as it is now, while it is on the stack or paused
            const live = findLayer(view, id) ?? view.paused.get(id) ?? null
            const { height } = size
            // A call that is over turns gray: the colors are for the calls that are still open.
            const color = live ? colors(call.scopeIndex) : OVER_COLOR
            if (detail !== 'card') {
                // A call that is over shows the answer it gave back.
                const result = live ? (live.status === 'returning' ? live.result : undefined) : call.result
                return [{ id, far: { title: call.title, result, isBare: detail === 'dot', width: size.width }, card: null, place, height, color }]
            }
            const layer = getCallAt(views, view, id)
            if (!layer) return []
            const caller = getWaiter(id, view)
            const isOver = !live
            const hadCaller = !!start && !!getWaiter(id, start)
            const wasOver = !!start && call.firstStep <= start.index && isOverAt(id, start)
            return [{
                id,
                far: null,
                card: {
                    layer,
                    // A call that is over only has a look one step earlier when it has a part in this step.
                    previous: (start && (findLayer(start, id) ?? start.paused.get(id)))
                        ?? (start && isOver && active.has(id) && call.firstStep <= start.index ? getCallAt(views, start, id) ?? null : null),
                    marks: marksOf(id),
                    caller: caller ? { layer: caller, marks: marksOf(caller.id) } : null,
                    isOver,
                    // only given when the card changes in this step: its tab comes up, or it steps back
                    was: start && ((caller && !hadCaller) || (isOver && !wasOver)) ? { hadCaller, isOver: wasOver } : null,
                    opening: !start || start.index >= call.firstStep ? null : isCopyInSight ? 'scroll' : 'call',
                    calling: view.calling?.layerId === id ? view.calling.mark : null,
                    called: start?.calling?.layerId === id ? start.calling.mark : null,
                    isActive: active.has(id),
                },
                place,
                height,
                color,
            }]
        })
    }, [shown, active, view, start, views, colors, isCopyInSight])

    // Every call that is drawn and has a line to its caller.
    const pairs = useMemo(() => {
        const cards = new Set(drawn.flatMap(item => item.card ? [item.id] : []))
        // The calls of one caller stand in rows: a line to a lower row goes round the rows above it.
        const detours = new Map<number, Map<number, Detour[]>>()
        const viaOf = (id: number, parentId: number, callerPlace: Place, callerSize: Size) => {
            const children = tree.calls.get(parentId)?.children ?? []
            if (children.length <= TREE.perRow) return []
            if (!detours.has(parentId)) {
                const rooms = children.flatMap(child => {
                    const spot = places.get(child)
                    const width = sizes.get(child)?.width
                    return spot && width !== undefined ? [{ ...spot.box, id: child, to: spot.card.x + (width / 2) * spot.card.scale }] : []
                })
                const rows = rooms.length === children.length ? children.flatMap((_, index) => index % TREE.perRow === 0 ? [rooms.slice(index, index + TREE.perRow)] : []) : []
                const scale = callerPlace.scale
                detours.set(parentId, findDetours(rows, callerPlace.x + (callerSize.width / 2) * scale, TREE.between * scale, CALL_LINE_WIDTH * scale * TREE.shrink * 2.4))
            }
            return detours.get(parentId)?.get(id) ?? []
        }
        return shown.flatMap(({ call, place, size }): Pair[] => {
            const { id, parentId } = call
            const callerPlace = parentId !== null ? places.get(parentId)?.card : undefined
            const callerSize = parentId !== null ? sizes.get(parentId) : undefined
            if (parentId === null || !callerPlace || !callerSize || !canDraw(callerPlace, callerSize)) return []
            return [{
                id,
                parentId,
                place,
                size,
                callerPlace,
                callerSize,
                isBack: cards.has(id) && isOverAt(id, view),
                isCallerBack: cards.has(parentId) && isOverAt(parentId, view),
                via: viaOf(id, parentId, callerPlace, callerSize),
            }]
        })
    }, [shown, drawn, view, places, sizes, tree])

    // Reads positions from the cards once they are laid out, and adds the scene's own movements
    // to the film: a new call's card opening, the values that fly, and a line that follows the
    // call it starts from.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene) return
        // Positions are read at the first moment of the film, whichever way it will play, so
        // that a step looks the same forward and backward.
        const moment = film?.getTime() ?? 0
        film?.seek(0)

        const cardsById = new Map<number, HTMLElement>()
        scene.querySelectorAll<HTMLElement>('[data-layer]').forEach(card => cardsById.set(Number(card.dataset.layer), card))
        const cardOf = (id: number) => cardsById.get(id) ?? null
        const placeOf = (card: HTMLElement) => places.get(Number(card.dataset.layer))?.card
        const toSpot = (box: Box, place: Place): Spot => ({
            x: place.x + (box.x + box.width / 2) * place.scale,
            y: place.y + (box.y + box.height / 2) * place.scale,
            width: box.width * place.scale,
            height: box.height * place.scale,
            scale: place.scale,
        })
        const toRect = (box: Box, place: Place): Rect => ({
            x: place.x + box.x * place.scale,
            y: place.y + box.y * place.scale,
            width: box.width * place.scale,
            height: box.height * place.scale,
        })
        const find = (anchor: Anchor) => {
            // A row of an object stands among the objects, which belong to no card.
            if (anchor.place === 'object') {
                // The peek beside the running call's card comes first: it is what the camera shows.
                const near = peek ? scene.querySelector<HTMLElement>('[data-peek-zone]') : null
                const nearBox = near ? getAnchorBox(near, anchor) : null
                if (peek && near && nearBox) return { card: near, place: peek.place, box: nearBox }
                const zone = scene.querySelector<HTMLElement>('[data-zone]')
                const box = zone && shelf ? getAnchorBox(zone, anchor) : null
                return zone && shelf && box ? { card: zone, place: shelf, box } : null
            }
            // The line a caller waits on stands on the tab of the call it waits for.
            const tab = anchor.place === 'summary' ? scene.querySelector<HTMLElement>(`[data-tab-of="${anchor.layerId}"]`) : null
            const card = tab ? tab.closest<HTMLElement>('[data-layer]') : cardOf(anchor.layerId)
            const place = card && placeOf(card)
            const box = card && getAnchorBox(card, anchor)
            return card && place && box ? { card, place, box } : null
        }

        // the calls whose caller shows code, but not the page the call is written on
        const offPage = new Set<number>()
        const readSites = () => {
            const read = new Map<number, Site>()
            offPage.clear()
            for (const { call } of shown) {
                const callerCard = call.parentId !== null && call.site ? cardOf(call.parentId) : null
                const written = callerCard && call.site && getLastLineBox(callerCard, call.site)
                if (written) read.set(call.id, { x: written.x + written.width / 2, y: written.y + written.height / 2, width: written.width })
                else if (callerCard?.querySelector('[data-code]')) offPage.add(call.id)
            }
            return read
        }
        // where the calls are written before the step changes the code around them
        const first = readSites()

        // Where a value lands is read at the last moment of the film: by then the code has made
        // room for it, so it lands on the very place its tile takes. So is where the calls are written.
        const flights = start ? view.flights : []
        film?.seek(film.getLength())
        const landings = flights.map(flight => find(flight.to))
        const read = film ? readSites() : first
        film?.seek(0)

        const fresh = !!film && !!start && openedRef.current !== film
        if (film) openedRef.current = film
        const ways = new Map<number, { turn: Point, bottom: Point, end: Point, via: Detour[] }>()
        for (const pair of pairs) {
            const { id, place } = pair
            const site = read.get(id)
            if (!site) continue
            const line = getEnds(pair, site, metrics.line)
            const drop = TREE.rise * place.scale
            // as the line is drawn: with the arrow on the tab while the caller's line stands there
            const hasTab = !!getWaiter(id, view) && !!scene.querySelector(`[data-layer="${id}"]`)
            const width = CALL_LINE_WIDTH * place.scale
            const old = first.get(id)
            // An answer goes up the line as it stands when the step starts: to the call, which the
            // answer replaces only when it lands.
            if (active.has(id)) {
                const { from, to, top } = getEnds(pair, old ?? site, metrics.line)
                const { turn } = routeCallLine(from, to, drop, hasTab, width, pair.via)
                ways.set(id, { turn: { x: to.x, y: turn }, bottom: from, end: { x: from.x, y: top ?? from.y - from.foot }, via: pair.via })
            }

            // The code around a call changed: the line follows the call to where it is written now.
            if (!film || !fresh || !old || !canMovePaths()) continue
            if (Math.abs(old.x - site.x) < 0.5 && Math.abs(old.width - site.width) < 0.5) continue
            const before = getEnds(pair, old, metrics.line)
            // A value that flies into the code gets its room just before it lands (see ValueTile).
            const lands = flights.some(flight => flight.to.place === 'code' && flight.to.layerId === pair.parentId)
            const timing = { at: lands ? TIMING.flight - TIMING.morph : 0, duration: TIMING.morph, easing: EASING.move }
            film.add(
                scene.querySelector(`[data-call-line="${id}"]`),
                [before, line].map(moment => ({ d: `path("${routeCallLine(moment.from, moment.to, drop, hasTab, width, pair.via).path}")` })),
                timing,
            )
            const stem = scene.querySelector(`[data-call-stem="${id}"]`)
            film.add(stem, [{ transform: `translateX(${before.from.x - line.from.x}px)` }, { transform: 'translateX(0px)' }], timing)
        }

        const routes: Route[] = []
        for (const [position, flight] of flights.entries()) {
            const from = find(flight.from)
            const to = landings[position]
            if (!from || !to) continue
            const first = toSpot(from.box, from.place)
            const last = toSpot(to.box, to.place)
            // An answer goes back along the line of its call: out of the side of "gives back", up
            // the line to the call, and from there into its place in the code.
            const way = from.card !== to.card && tree.calls.get(flight.from.layerId)?.parentId === flight.to.layerId
                ? ways.get(flight.from.layerId)
                : undefined
            if (way) {
                const pill = from.card.querySelector<HTMLElement>('[data-result]')
                const given = pill ? toSpot(getBoxWithin(pill, from.card), from.place) : first
                const out = { x: given.x + Math.sign(way.turn.x - given.x) * given.width / 2, y: given.y }
                const tube = routeAnswer(out, way.turn, way.bottom, way.end, way.via)
                routes.push({ flight, from: given, to: last, path: `${tube} Q ${way.end.x} ${last.y} ${last.x} ${last.y}`, tube })
                continue
            }
            // An answer goes to the header of its own card: along the rest of its line, up beside
            // the code and in from the left, over no other code.
            const ownSize = flight.to.place === 'result' && from.card === to.card ? sizes.get(flight.to.layerId) : undefined
            if (ownSize) {
                const lane = Math.max(getAround(from.place, ownSize, metrics).lane, first.x)
                routes.push({ flight, from: first, to: last, path: toRoundedPath([[first.x, first.y], [lane, first.y], [lane, last.y], [last.x, last.y]], 18 * from.place.scale) })
                continue
            }
            // Everything else is thrown from where it is to where it is needed.
            routes.push({ flight, from: first, to: last, path: routeThrow(first, last, Math.max(first.scale, last.scale)) })
        }

        // where the scroll of a function stands, or the one of the main program without a ref
        const findScroll = (ref?: number): Rect | null => {
            if (ref === undefined) return source && { x: source.x, y: source.y, width: scrollWidth * source.scale, height: getScriptHeight(code, getMainScript(code), scrollWidth) * source.scale }
            const position = view.scrolls.findIndex(scroll => scroll.ref === ref && !scroll.more)
            return scrolls && position >= 0 ? toRect(layoutScrolls(code, view.scrolls, scrollWidth, metrics.isNarrow)[position], scrolls) : null
        }

        // Where a name or an object holds the spirit of a function: in the memory of the call itself
        // first, then in an object, then in the memory of the calls around it.
        const findSpirit = (mark: string, layerId: number, to: Spot): Spot | null => {
            const zone = scene.querySelector<HTMLElement>('[data-zone]')
            const own = cardOf(layerId)
            const others = [...view.layers].reverse().map(layer => cardOf(layer.id)).filter(card => card !== own)
            for (const holder of [own, zone, ...others]) {
                const place = holder && (holder === zone ? shelf : placeOf(holder))
                if (!holder || !place) continue
                const item = [...holder.querySelectorAll<SVGElement>(holder === zone ? '[data-entry] [data-spirit]' : '[data-cell] [data-spirit]')].find(one => one.dataset.spirit === mark)
                // the spirit stands in the middle of its token
                const token = item?.closest<HTMLElement>('[data-link]')
                if (!item || !token) continue
                const around = getBoxWithin(token, holder)
                const [width, height] = [item.clientWidth, item.clientHeight]
                const spot = toSpot({ x: around.x + (around.width - width) / 2, y: around.y + (around.height - height) / 2, width, height }, place)
                // One on a card that is drawn much bigger is too far away.
                return spot.scale <= MAX_SOURCE * to.scale ? spot : null
            }
            return null
        }

        // A script starts to run: a card with a copy of it comes out of its scroll. It is covered
        // by the paper of the scroll at first.
        if (film && start && fresh) {
            // A call that wakes up has its card already.
            const known = new Set([...start.layers.filter(layer => !layer.isScroll).map(layer => layer.id), ...start.paused.keys()])
            view.layers.filter(layer => !known.has(layer.id)).forEach(layer => {
                const card = cardOf(layer.id)
                const home = places.get(layer.id)?.card
                if (!card || !home) return
                const caller = layer.depth > 0 ? view.layers[layer.depth - 1] : undefined
                const callerCard = caller && cardOf(caller.id)
                const from = caller && places.get(caller.id)?.card
                const site = callerCard && getFocusBox(callerCard)
                const scroll = !caller || layer.fn ? findScroll(layer.fn?.ref) : null
                const { sheet } = PAPERS[caller ? 'function' : 'main']
                const paper = card.querySelector('[data-morph]')
                // The scroll is in view: a copy of it rises, as wide as the scroll, and turns from
                // paper into a card. Only then it leaves for its place, and the camera with it.
                if (isCopyInSight && scroll) {
                    const at = (grow: number) => {
                        const scale = scroll.width / card.offsetWidth * grow
                        return `translate(${scroll.x + (scroll.width - card.offsetWidth * scale) / 2}px, ${scroll.y + Math.max(0, scroll.height - card.offsetHeight * scale) / 2}px) scale(${scale})`
                    }
                    const duration = COPY.rise + COPY.move
                    film.add(
                        card,
                        [
                            { transform: at(1), easing: EASING.move },
                            { transform: at(RISE), offset: COPY.rise / duration, easing: EASING.camera },
                            { transform: `translate(${home.x}px, ${home.y}px) scale(${home.scale})` },
                        ],
                        { duration },
                    )
                    film.add(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 140 })
                    film.add(paper, [{ opacity: 1, backgroundColor: sheet }, { opacity: 0, backgroundColor: sheet }], { duration: COPY.rise, easing: 'ease-in-out' })
                    return
                }
                const written = site && from ? toRect(site, from) : null
                if (!written) return
                film.add(
                    card,
                    [
                        { transform: `translate(${written.x}px, ${written.y}px) scale(${written.width / card.offsetWidth}, ${written.height / card.offsetHeight})` },
                        { transform: `translate(${home.x}px, ${home.y}px) scale(${home.scale}, ${home.scale})` },
                    ],
                    { duration: TIMING.move, easing: EASING.flight },
                )
                film.add(
                    paper,
                    [{ opacity: 1, backgroundColor: sheet }, { opacity: 0.9, backgroundColor: sheet, offset: 0.3 }, { opacity: 0, backgroundColor: sheet }],
                    { duration: TIMING.move, easing: 'ease-in' },
                )
            })
        }

        // A function is called: its spirit comes to the call, and its play button is pressed there.
        let pressed: Pressed | null = null
        // One step later all that is left of it is on its way out.
        const isLeaving = !view.calling
        const calling = view.calling ?? start?.calling
        const callerCard = calling && cardOf(calling.layerId)
        const callerPlace = callerCard && placeOf(callerCard)
        const room = callerCard?.querySelector<HTMLElement>('[data-call-spirit]')
        const spirit = room?.querySelector<SVGElement>('[data-spirit]')
        if (calling && callerCard && callerPlace && room && spirit) {
            const { ref, mark, layerId } = calling
            // it takes its room at the end of the film, and has it until the start of the next one
            if (!isLeaving) film?.seek(film.getLength())
            const corner = getBoxWithin(room, callerCard)
            film?.seek(0)
            const [width, height] = [spirit.clientWidth, spirit.clientHeight]
            const to = toSpot({ x: corner.x, y: corner.y + (corner.height - height) / 2, width, height }, callerPlace)
            const size = sizes.get(layerId)
            const target = findScroll(ref)
            const card = size && { x: callerPlace.x, y: callerPlace.y, width: size.width * callerPlace.scale, height: size.height * callerPlace.scale }
            // the light leaves the button at its lower end
            const button = { x: to.x + (PLAY.x - 0.5) * to.width, y: to.y + (PLAY.y - 0.5 + PLAY.radius) * to.height }
            pressed = {
                mark,
                to,
                from: film && !isLeaving ? findSpirit(mark, layerId, to) : null,
                isLeaving,
                path: isCopyInSight && target && card ? routePress(button, to.y + metrics.line / 2 * callerPlace.scale, card, target, metrics.isNarrow, callerPlace.scale) : null,
            }
            if (fresh && film && !isLeaving) {
                film.add(
                    spirit,
                    pressed.from ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(0.3)' }, { opacity: 1, transform: 'none' }],
                    pressed.from ? { at: TIMING.flight, duration: 60 } : { at: TIMING.flight - TIMING.pop, duration: TIMING.pop, easing: EASING.pop },
                )
                pressPlay(film, spirit)
            }
        }

        film?.seek(moment)
        setMeasured(last => {
            const known = last && last.views === views && last.metrics === metrics ? last.sites : NO_SITES
            const sites = new Map<number, Site>()
            for (const { call } of shown) {
                const site = read.get(call.id) ?? known.get(call.id)
                if (site !== undefined) sites.set(call.id, offPage.has(call.id) ? { ...site, isOffPage: true } : site)
            }
            return { film, routes, pressed, sites, views, metrics }
        })
    }, [view, start, film, shown, active, drawn, pairs, tree, places, sizes, shelf, source, scrolls, scrollWidth, code, peek, views, metrics, isCopyInSight])

    const { trace, pointers } = usePointedLinks({ sceneRef, view, film, code, crowd: views.getCrowd(), metrics, places, sizes, shelf, scrolls, scrollWidth, peek })

    const motion = useMemo(() => ({
        film: start ? film : null,
        land: start && view.flights.length > 0 ? TIMING.flight : 0,
        targets: start ? view.flights.map(flight => flight.to) : [],
    }), [film, start, view])

    const cards = new Map(drawn.flatMap(item => item.card ? [[item.id, item.card] as const] : []))
    const lines: CallLine[] = pairs.flatMap(pair => {
        const { id, parentId, place, callerPlace } = pair
        const call = tree.calls.get(id)
        if (!call) return []
        const { from, to, top } = getEnds(pair, sites.get(id), metrics.line)
        const card = cards.get(id)
        const hasTab = !!card?.caller
        const isNew = !!start && start.index < call.firstStep
        const hadTab = !!card && !!start && !!getWaiter(id, start)
        // The line of a call that is over leaves with the step that ends the call. Later it shows
        // only while its card is pointed at, so the lines on the canvas are the ones in use.
        const isOver = isOverAt(id, view)
        const isShown = !isOver || isOverview || pointedCall === id
        const isLeaving = !isShown && !!start && start.index >= call.firstStep && !isOverAt(id, start)
        if (!isShown && !isLeaving) return []
        // The answer goes back up in a tube that takes the place of the line.
        const isAnswering = !!start && !!card && cards.has(parentId)
            && view.flights.some(flight => flight.kind === 'answer' && flight.from.layerId === id && flight.to.layerId === parentId)
        // A line that leaves keeps the look it had.
        const isPale = isOver && !isLeaving
        return [{
            id,
            from,
            to,
            drop: TREE.rise * place.scale,
            via: pair.via,
            hasTab,
            color: isPale ? OVER_COLOR.backgroundColor : colors(call.scopeIndex).backgroundColor,
            width: CALL_LINE_WIDTH * place.scale,
            isOver: isPale,
            isPointed: pointedCall === id,
            isLeaving,
            isAnswering,
            stem: top !== null && cards.has(parentId) ? { top, scale: callerPlace.scale } : null,
            was: start && active.has(id) && (isNew || hadTab !== hasTab) ? { isNew, hadTab, at: isNew && isCopyInSight ? COPY.rise + COPY.move : 0 } : null,
        }]
    })

    const allPointers = [pointers, keptPointers, cardPointers]
    const routes = film && measured?.film === film ? measured.routes : []
    const pressed = measured?.film === film ? measured.pressed : null

    return (
        <StageMotionContext.Provider value={motion}>
            <div
                ref={sceneRef}
                className='absolute left-0 top-0'
                onPointerDown={event => allPointers.forEach(({ onPointerDown }) => onPointerDown(event))}
                onPointerOver={event => allPointers.forEach(({ onPointerOver }) => onPointerOver(event))}
                onPointerLeave={event => allPointers.forEach(({ onPointerLeave }) => onPointerLeave(event))}
            >
                {pointedKept !== undefined && (
                    <style>{`[data-kept="${pointedKept}"], [data-keeps="${pointedKept}"] { filter: drop-shadow(0 0 2px ${getKeptColor(Number(pointedKept))}) drop-shadow(0 0 6px ${getKeptColor(Number(pointedKept))}); }`}</style>
                )}
                {/* the spirit whose button is pressed comes to life */}
                {view.calling && <style>{`[data-call-spirit] { --life: 100%; --awake: 100%; }`}</style>}
                {/* What stands on the canvas. A card that opens is over the rest of it, and under what flies. */}
                <div className='isolate'>
                    {drawn.map(({ id, far, card, place, height, color }) => {
                        if (far) return <FarCard key={id} id={id} {...far} color={color} place={place} height={height} />
                        if (!card) return null
                        const { isActive, ...parts } = card
                        return (
                            // Nothing moves on a card that has no part in the step, so it is not drawn again.
                            <StageMotionContext.Provider key={id} value={isActive ? motion : STILL}>
                                <LayerCard {...parts} code={code} metrics={metrics} color={color} place={place} height={height} />
                            </StageMotionContext.Provider>
                        )
                    })}

                    {/* over the cards, so that a line runs on over the edge of the caller's card and its shadow */}
                    <CallLines calls={lines} />

                    {shelf && (view.objects.length > 0 || !!start?.objects.some(object => object.isLoose)) && (
                        <ObjectsShelf
                            objects={view.objects}
                            previous={start?.objects ?? null}
                            style={{ transform: `translate(${shelf.x}px, ${shelf.y}px) scale(${shelf.scale})` }}
                            hasPlate={metrics.isNarrow}
                        />
                    )}
                    {source && <MainScroll code={code} width={scrollWidth} height={getScriptHeight(code, getMainScript(code), scrollWidth)} place={source} />}
                    {scrolls && (view.scrolls.length > 0 || !!start?.scrolls.some(scroll => scroll.isLoose)) && (
                        <ScrollShelf
                            scrolls={view.scrolls}
                            previous={start?.scrolls ?? null}
                            code={code}
                            width={scrollWidth}
                            isNarrow={metrics.isNarrow}
                            called={view.calling?.ref}
                            calledBefore={start?.calling?.ref}
                            style={{ transform: `translate(${scrolls.x}px, ${scrolls.y}px) scale(${scrolls.scale})` }}
                        />
                    )}
                    <CallStems calls={lines} />
                </div>
                {peek && (
                    <ObjectsShelf
                        objects={view.objects.filter(object => peek.refs.includes(object.ref))}
                        previous={start?.objects ?? null}
                        style={{ transform: `translate(${peek.place.x}px, ${peek.place.y}px) scale(${peek.place.scale})` }}
                        peek={peek}
                    />
                )}

                {trace && <PointedLinks trace={trace} />}

                {pressed && <Press key={`${view.index}`} pressed={pressed} fontSize={metrics.font} />}
                {routes.map((route, position) => <Pulses key={`pulses-${position}`} route={route} />)}
                {routes.map((route, position) => <Packet key={`packet-${position}`} route={route} fontSize={metrics.font} />)}
            </div>
        </StageMotionContext.Provider>
    )
}

export default Scene
