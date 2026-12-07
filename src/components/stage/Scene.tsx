import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Anchor, Layer, StepView } from '@/core/stepViews'
import { RunTree, getCallsAt } from '@/core/runTree'
import {
    CallPlace,
    Metrics,
    Place,
    Point,
    Range,
    Rect,
    Size,
    getTrailLength,
    placeDots,
    routeAnswer,
    routeOnCard,
    routeThrow,
    routeWire,
    toRoundedPath,
} from '@/components/stage/geometry'
import { Box, getAnchorBox, getBoxWithin, getCodeBox, getFocusBox } from '@/components/stage/anchors'
import { EASING, StageMotionContext, TIMING } from '@/components/stage/motion'
import { getLayerColor, getObjectBadge } from '@/components/stage/colors'
import LayerCard from '@/components/stage/LayerCard'
import ObjectsShelf from '@/components/stage/ObjectsShelf'
import { Packet, Pipe, Route, Spot } from '@/components/stage/Flights'
import { CallLine, CallLines, ObjectWire, ObjectWires } from '@/components/stage/Links'

type SceneProps = {
    view: StepView
    // The step before this one, when the viewer just moved one step forward. Only then do things animate.
    previous: StepView | null
    code: string
    metrics: Metrics
    tree: RunTree
    // where every call of the run stands on the canvas, and how big its card is
    places: Map<number, CallPlace>
    sizes: Map<number, Size>
    // where the objects stand
    shelf: Place
    maxScopeIndex: number
    pace: number
}

// What is read from the laid out cards at every step: positions that depend on the text in them.
type Measured = {
    step: number
    routes: Route[]
    // For every call, where it is written in its caller's code: the middle of the call, across.
    sites: Map<number, number>
    wires: ObjectWire[]
}

// A way shorter than this needs no pipe: the value just hops over.
const MIN_PIPE_LENGTH = 14

const isSameRange = (a: Range, b: Range) => a[0] === b[0] && a[1] === b[1]

const isWithin = (inner: Range, outer: Range) => inner[0] >= outer[0] && inner[1] <= outer[1]

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A function call opens: its card grows out of the call in the caller's code, down to its own place.
const openCard = (card: HTMLElement, site: Rect, home: Place, duration: number) => {
    const small = `translate(${site.x}px, ${site.y}px) scale(${site.width / card.offsetWidth}, ${site.height / card.offsetHeight})`
    const full = `translate(${home.x}px, ${home.y}px) scale(${home.scale}, ${home.scale})`
    const cover = card.querySelector<HTMLElement>('[data-morph]')
    return [
        card.animate([{ transform: small }, { transform: full }], { duration, easing: EASING.flight }),
        cover?.animate([{ opacity: 1 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration, easing: 'ease-in' }),
    ]
}

// Everything that stands on the canvas: one card for every call so far, the lines between them,
// the objects with their wires, and the values that fly.
const Scene: React.FC<SceneProps> = ({ view, previous, code, metrics, tree, places, sizes, shelf, maxScopeIndex, pace }) => {
    const sceneRef = useRef<HTMLDivElement>(null)
    const [landedStep, setLandedStep] = useState(-1)
    const [measured, setMeasured] = useState<Measured | null>(null)
    const isAnimated = previous !== null
    const isTakingOff = isAnimated && view.flights.length > 0 && landedStep !== view.index

    // The newest pace for the effect below, which must not run again when only the pace changes.
    const latest = useRef({ pace })
    latest.current = { pace }

    const layers = useMemo(() => getCallsAt(tree, view), [tree, view])

    const cards = useMemo(() => {
        // While a value flies toward the code, the code still shows what was there before.
        // The value takes its place when it lands.
        const incoming = isTakingOff ? view.flights.map(flight => flight.to) : []
        const anchors = view.flights.flatMap(flight => [flight.from, flight.to])
        const isAwaited = (layer: Layer, range: Range) => incoming.some(target =>
            target.place === 'code' && target.layerId === layer.id && isSameRange(target.range, range)
        )
        const marksOf = (layer: Layer) => anchors.flatMap(anchor => anchor.layerId === layer.id && 'range' in anchor ? [anchor.range] : [])
        const shown = new Map(layers.map(layer => [layer.id, {
            ...layer,
            subs: [
                ...layer.subs.filter(sub => !isAwaited(layer, sub.range)),
                // What the awaited value will cover is still in view until it lands.
                ...layer.covered.filter(sub => layer.subs.some(outer => isAwaited(layer, outer.range) && isWithin(sub.range, outer.range))),
            ],
        }]))
        const live = new Set(view.layers.map(layer => layer.id))

        return layers.flatMap(({ id }) => {
            const layer = shown.get(id)
            const call = tree.calls.get(id)
            if (!layer || !call) return []
            const parent = call.parentId !== null ? shown.get(call.parentId) : undefined
            // The caller's line stands on this card's tab for as long as the caller waits for this call.
            const isAwaitedCall = !!parent && parent.status === 'waiting' && view.layers[parent.depth + 1]?.id === id
            return [{
                layer,
                marks: marksOf(layer),
                caller: parent && isAwaitedCall
                    ? { layer: parent, marks: marksOf(parent), color: getLayerColor(parent.scopeIndex, maxScopeIndex) }
                    : null,
                isOver: !live.has(id),
            }]
        })
    }, [layers, view, tree, isTakingOff, maxScopeIndex])

    // Reads positions from the cards of this step, once they are laid out.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene) return
        const cardOf = (id: number) => scene.querySelector<HTMLElement>(`[data-layer="${id}"]`)
        const placeOf = (card: HTMLElement) => places.get(Number(card.dataset.layer))?.card
        const toSpot = (box: Box, place: Place): Spot => ({
            x: place.x + (box.x + box.width / 2) * place.scale,
            y: place.y + (box.y + box.height / 2) * place.scale,
            width: box.width * place.scale,
            height: box.height * place.scale,
            scale: place.scale,
        })
        const find = (anchor: Anchor) => {
            // The line a caller waits on stands on the tab of the call it waits for.
            const tab = anchor.place === 'summary' ? scene.querySelector<HTMLElement>(`[data-tab-of="${anchor.layerId}"]`) : null
            const card = tab ? tab.closest<HTMLElement>('[data-layer]') : cardOf(anchor.layerId)
            const place = card && placeOf(card)
            const box = card && getAnchorBox(card, anchor)
            return card && place && box ? { card, place, box } : null
        }

        const sites = new Map<number, number>()
        const pipes = new Map<number, { top: Point, bottom: Point }>()
        for (const { id } of layers) {
            const call = tree.calls.get(id)
            const callerCard = call && call.parentId !== null ? cardOf(call.parentId) : null
            const callerPlace = callerCard && placeOf(callerCard)
            if (!call || call.parentId === null || !call.site || !callerCard || !callerPlace) continue
            const written = getCodeBox(callerCard, call.site)
            const place = places.get(id)?.card
            const size = sizes.get(id)
            const callerSize = sizes.get(call.parentId)
            if (!written) continue
            const x = callerPlace.x + (written.x + written.width / 2) * callerPlace.scale
            sites.set(id, x)
            if (place && size && callerSize) {
                pipes.set(id, {
                    top: { x: place.x + (size.width / 2) * place.scale, y: place.y },
                    bottom: { x, y: callerPlace.y + callerSize.height * callerPlace.scale },
                })
            }
        }

        const routes: Route[] = []
        for (const flight of view.flights) {
            const from = find(flight.from)
            const to = find(flight.to)
            if (!from || !to) continue
            const start = toSpot(from.box, from.place)
            const end = toSpot(to.box, to.place)
            if (from.card === to.card) {
                // On one card the pipe runs between the lines of code, in the card's own pixels.
                const local = { x: 0, y: 0, scale: 1 }
                const codeEnd = flight.to.place === 'code' ? 'to' : flight.from.place === 'code' ? 'from' : null
                const dots = routeOnCard(toSpot(from.box, local), toSpot(to.box, local), codeEnd, metrics.line)
                const drawn = placeDots(dots, from.place)
                const radius = 10 * from.place.scale
                routes.push({
                    flight,
                    from: start,
                    to: end,
                    path: toRoundedPath([[start.x, start.y], ...drawn, [end.x, end.y]], radius),
                    pipe: getTrailLength(dots) < MIN_PIPE_LENGTH ? null : {
                        path: toRoundedPath(drawn, radius),
                        start: { x: drawn[0][0], y: drawn[0][1] },
                        end: { x: drawn[drawn.length - 1][0], y: drawn[drawn.length - 1][1] },
                    },
                    scale: from.place.scale,
                })
                continue
            }
            // An answer goes back up the pipe of its call: out of the side of "gives back", up the
            // pipe, and in from under the line that waits for it.
            const pipe = tree.calls.get(flight.from.layerId)?.parentId === flight.to.layerId ? pipes.get(flight.from.layerId) : undefined
            if (pipe) {
                const pill = from.card.querySelector<HTMLElement>('[data-result]')
                const given = pill ? toSpot(getBoxWithin(pill, from.card), from.place) : start
                const out = { x: given.x - given.width / 2, y: given.y }
                const into = { x: end.x, y: end.y + end.height / 2 }
                const drawn = routeAnswer(out, pipe.top, pipe.bottom, into)
                routes.push({ flight, from: given, to: end, path: `${drawn} L ${end.x} ${end.y}`, pipe: { path: drawn, start: out, end: into }, scale: end.scale })
                continue
            }
            // Anything else between two cards is thrown.
            const path = routeThrow(start, end)
            routes.push({ flight, from: start, to: end, path, pipe: { path, start, end }, scale: Math.max(start.scale, end.scale) })
        }

        const wires: ObjectWire[] = []
        const zone = scene.querySelector<HTMLElement>('[data-zone]')
        if (zone) {
            const toRect = (element: HTMLElement, within: HTMLElement, place: Place): Rect => {
                const box = getBoxWithin(element, within)
                return { x: place.x + box.x * place.scale, y: place.y + box.y * place.scale, width: box.width * place.scale, height: box.height * place.scale }
            }
            const targets = [...zone.querySelectorAll<HTMLElement>('[data-object]')]
            scene.querySelectorAll<HTMLElement>('[data-memory] [data-link], [data-object] [data-link]').forEach((token, position) => {
                const ref = Number(token.dataset.link)
                const lane = targets.findIndex(item => Number(item.dataset.object) === ref)
                const card = token.closest<HTMLElement>('[data-layer]')
                const place = card ? placeOf(card) : shelf
                if (lane < 0 || !place) return
                wires.push({
                    key: `${position}-${ref}`,
                    ...routeWire(toRect(token, card ?? zone, place), toRect(targets[lane], zone, shelf), { isFromObject: !card, lane, zoneTop: shelf.y }),
                    color: getObjectBadge(ref).color,
                    width: 2 * place.scale,
                })
            })
        }
        setMeasured({ step: view.index, routes, sites, wires })
    }, [view, layers, tree, places, sizes, shelf, metrics.line])

    // Nothing to wait for when a flight has no visible start or end.
    useEffect(() => {
        if (isTakingOff && measured?.step === view.index && measured.routes.length === 0) setLandedStep(view.index)
    }, [isTakingOff, measured, view.index])

    // Opens the card of a call that just started.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene || !previous) return
        const cardOf = (id: number) => scene.querySelector<HTMLElement>(`[data-layer="${id}"]`)
        const known = new Set(previous.layers.map(layer => layer.id))
        const animations: (Animation | undefined)[] = []

        view.layers.filter(layer => layer.depth > 0 && !known.has(layer.id)).forEach(layer => {
            const caller = view.layers[layer.depth - 1]
            const card = cardOf(layer.id)
            const callerCard = cardOf(caller.id)
            const home = places.get(layer.id)?.card
            const from = places.get(caller.id)?.card
            const site = callerCard && getFocusBox(callerCard)
            if (!card || !home || !from || !site) return
            const written = { x: from.x + site.x * from.scale, y: from.y + site.y * from.scale, width: site.width * from.scale, height: site.height * from.scale }
            animations.push(...openCard(card, written, home, TIMING.move * latest.current.pace))
        })
        return () => cancelAll(animations)
    }, [view, previous, places])

    const motion = useMemo(() => ({
        isAnimated,
        isFlying: isTakingOff,
        targets: isTakingOff ? view.flights.map(flight => flight.to) : [],
        pace,
    }), [isAnimated, isTakingOff, view, pace])

    const lines: CallLine[] = cards.flatMap(({ layer, isOver }) => {
        const call = tree.calls.get(layer.id)
        const place = places.get(layer.id)?.card
        const size = sizes.get(layer.id)
        const callerPlace = call && call.parentId !== null ? places.get(call.parentId)?.card : undefined
        const callerSize = call && call.parentId !== null ? sizes.get(call.parentId) : undefined
        if (!place || !size || !callerPlace || !callerSize) return []
        return [{
            id: layer.id,
            from: {
                x: measured?.sites.get(layer.id) ?? callerPlace.x + (callerSize.width / 2) * callerPlace.scale,
                y: callerPlace.y + callerSize.height * callerPlace.scale,
            },
            to: { x: place.x + (size.width / 2) * place.scale, y: place.y },
            color: getLayerColor(layer.scopeIndex, maxScopeIndex).backgroundColor,
            width: 11 * place.scale,
            isOver,
        }]
    })

    const isMeasured = measured?.step === view.index
    const handleLand = () => setLandedStep(view.index)

    return (
        <StageMotionContext.Provider value={motion}>
            <div ref={sceneRef} className='absolute left-0 top-0'>
                <CallLines calls={lines} />

                {cards.map(({ layer, marks, caller, isOver }) => (
                    <LayerCard
                        key={layer.id}
                        layer={layer}
                        previous={previous?.layers.find(item => item.id === layer.id) ?? null}
                        code={code}
                        metrics={metrics}
                        color={getLayerColor(layer.scopeIndex, maxScopeIndex)}
                        place={places.get(layer.id)?.card ?? { x: 0, y: 0, scale: 1 }}
                        height={sizes.get(layer.id)?.height ?? 0}
                        marks={marks}
                        caller={caller}
                        isOver={isOver}
                    />
                ))}

                {view.objects.length > 0 && (
                    <ObjectsShelf objects={view.objects} style={{ transform: `translate(${shelf.x}px, ${shelf.y}px)` }} />
                )}
                <ObjectWires wires={measured?.wires ?? []} />

                {isMeasured && measured.routes.map((route, position) => (
                    <Pipe key={`pipe-${view.index}-${position}`} route={route} isFlowing={isTakingOff} />
                ))}
                {isTakingOff && isMeasured && measured.routes.map((route, position) => (
                    <Packet key={`packet-${view.index}-${position}`} route={route} fontSize={metrics.font} onLand={handleLand} />
                ))}
            </div>
        </StageMotionContext.Provider>
    )
}

export default Scene
