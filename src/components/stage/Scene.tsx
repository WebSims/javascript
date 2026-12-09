import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Anchor, StepView } from '@/core/stepViews'
import { RunTree, getCallsAt } from '@/core/runTree'
import { CallPlace, Metrics, Place, Point, Rect, Size, routeAnswer, routeThrow, routeWire } from '@/components/stage/geometry'
import { Box, getAnchorBox, getBoxWithin, getCodeBox, getFocusBox } from '@/components/stage/anchors'
import { EASING, Film, StageMotionContext, TIMING } from '@/components/stage/motion'
import { getLayerColor, getObjectBadge } from '@/components/stage/colors'
import LayerCard from '@/components/stage/LayerCard'
import ObjectsShelf from '@/components/stage/ObjectsShelf'
import { Packet, Pulses, Route, Spot } from '@/components/stage/Flights'
import { CallLine, CallLines, ObjectWire, ObjectWires } from '@/components/stage/Links'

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
    tree: RunTree
    // where every call of the run stands on the canvas, and how big its card is
    places: Map<number, CallPlace>
    sizes: Map<number, Size>
    // where the objects stand
    shelf: Place
    maxScopeIndex: number
}

// What is read from the laid out cards: positions that depend on the text in them.
type Measured = {
    film: Film | null
    routes: Route[]
    // For every call, where it is written in its caller's code: the middle of the call, across.
    sites: Map<number, number>
    wires: ObjectWire[]
}

// Everything that stands on the canvas: one card for every call so far, the lines between them,
// the objects with their wires, and the values that fly.
const Scene: React.FC<SceneProps> = ({ view, before, film, code, metrics, tree, places, sizes, shelf, maxScopeIndex }) => {
    const sceneRef = useRef<HTMLDivElement>(null)
    const [measured, setMeasured] = useState<Measured | null>(null)
    // Nothing moves without both the film and the step it starts from.
    const start = film ? before : null

    const layers = useMemo(() => getCallsAt(tree, view), [tree, view])

    const cards = useMemo(() => {
        const anchors = view.flights.flatMap(flight => [flight.from, flight.to])
        const byId = new Map(layers.map(layer => [layer.id, layer]))
        const live = new Set(view.layers.map(layer => layer.id))
        const liveBefore = new Set((start?.layers ?? []).map(layer => layer.id))
        // The caller's line stands on a card's tab for as long as the caller waits for that call.
        const isAwaited = (id: number, parentId: number, at: StepView) => {
            const parent = at.layers.find(layer => layer.id === parentId)
            return !!parent && parent.status === 'waiting' && at.layers[parent.depth + 1]?.id === id
        }

        return layers.flatMap(layer => {
            const call = tree.calls.get(layer.id)
            if (!call) return []
            const marksOf = (id: number) => anchors.flatMap(anchor => anchor.layerId === id && 'range' in anchor ? [anchor.range] : [])
            const parent = call.parentId !== null ? byId.get(call.parentId) : undefined
            const hasCaller = !!parent && call.parentId !== null && isAwaited(layer.id, call.parentId, view)
            return [{
                layer,
                previous: start?.layers.find(item => item.id === layer.id) ?? null,
                marks: marksOf(layer.id),
                caller: parent && hasCaller
                    ? { layer: parent, marks: marksOf(parent.id), color: getLayerColor(parent.scopeIndex, maxScopeIndex) }
                    : null,
                isOver: !live.has(layer.id),
                was: start
                    ? {
                        hadCaller: call.parentId !== null && isAwaited(layer.id, call.parentId, start),
                        isOver: call.firstStep <= start.index && !liveBefore.has(layer.id),
                    }
                    : null,
            }]
        })
    }, [layers, view, start, tree, maxScopeIndex])

    // Reads positions from the cards once they are laid out, and adds the scene's own movements
    // to the film: a new call's card opening, and the values that fly.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene) return
        // Positions are read at the first moment of the film, whichever way it will play, so
        // that a step looks the same forward and backward.
        const moment = film?.getTime() ?? 0
        film?.seek(0)

        const cardOf = (id: number) => scene.querySelector<HTMLElement>(`[data-layer="${id}"]`)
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
            // The line a caller waits on stands on the tab of the call it waits for.
            const tab = anchor.place === 'summary' ? scene.querySelector<HTMLElement>(`[data-tab-of="${anchor.layerId}"]`) : null
            const card = tab ? tab.closest<HTMLElement>('[data-layer]') : cardOf(anchor.layerId)
            const place = card && placeOf(card)
            const box = card && getAnchorBox(card, anchor)
            return card && place && box ? { card, place, box } : null
        }

        const sites = new Map<number, number>()
        const ends = new Map<number, { top: Point, bottom: Point }>()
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
                ends.set(id, {
                    top: { x: place.x + (size.width / 2) * place.scale, y: place.y },
                    bottom: { x, y: callerPlace.y + callerSize.height * callerPlace.scale },
                })
            }
        }

        // Where a value lands is read at the last moment of the film: by then the code has made
        // room for it, so it lands on the very place its tile takes.
        const flights = start ? view.flights : []
        film?.seek(film.getLength())
        const landings = flights.map(flight => find(flight.to))
        film?.seek(0)

        const routes: Route[] = []
        for (const [position, flight] of flights.entries()) {
            const from = find(flight.from)
            const to = landings[position]
            if (!from || !to) continue
            const first = toSpot(from.box, from.place)
            const last = toSpot(to.box, to.place)
            // An answer goes back along the line of its call: out of the side of "gives back", up
            // the line, and in from under the code that waits for it.
            const line = from.card !== to.card && tree.calls.get(flight.from.layerId)?.parentId === flight.to.layerId
                ? ends.get(flight.from.layerId)
                : undefined
            if (line) {
                const pill = from.card.querySelector<HTMLElement>('[data-result]')
                const given = pill ? toSpot(getBoxWithin(pill, from.card), from.place) : first
                const out = { x: given.x - given.width / 2, y: given.y }
                const into = { x: last.x, y: last.y + last.height / 2 }
                routes.push({ flight, from: given, to: last, path: `${routeAnswer(out, line.top, line.bottom, into)} L ${last.x} ${last.y}` })
                continue
            }
            // Everything else is thrown from where it is to where it is needed.
            routes.push({ flight, from: first, to: last, path: routeThrow(first, last, Math.max(first.scale, last.scale)) })
        }

        const wires: ObjectWire[] = []
        const zone = scene.querySelector<HTMLElement>('[data-zone]')
        if (zone) {
            const targets = [...zone.querySelectorAll<HTMLElement>('[data-object]')]
            scene.querySelectorAll<HTMLElement>('[data-memory] [data-link], [data-object] [data-link]').forEach((token, position) => {
                // A value that only stands in for what a slot held before has no wire.
                if (token.closest('[aria-hidden="true"]')) return
                const ref = Number(token.dataset.link)
                const lane = targets.findIndex(item => Number(item.dataset.object) === ref)
                const card = token.closest<HTMLElement>('[data-layer]')
                const place = card ? placeOf(card) : shelf
                if (lane < 0 || !place) return
                wires.push({
                    key: `${position}-${ref}`,
                    ...routeWire(
                        toRect(getBoxWithin(token, card ?? zone), place),
                        toRect(getBoxWithin(targets[lane], zone), shelf),
                        { isFromObject: !card, lane, zoneTop: shelf.y },
                    ),
                    color: getObjectBadge(ref).color,
                    width: 2 * place.scale,
                })
            })
        }

        // A function call opens: its card grows out of the call in the caller's code, down to its own place.
        if (film && start) {
            const known = new Set(start.layers.map(layer => layer.id))
            view.layers.filter(layer => layer.depth > 0 && !known.has(layer.id)).forEach(layer => {
                const caller = view.layers[layer.depth - 1]
                const card = cardOf(layer.id)
                const callerCard = cardOf(caller.id)
                const home = places.get(layer.id)?.card
                const from = places.get(caller.id)?.card
                const site = callerCard && getFocusBox(callerCard)
                if (!card || !home || !from || !site) return
                const written = toRect(site, from)
                film.add(
                    card,
                    [
                        { transform: `translate(${written.x}px, ${written.y}px) scale(${written.width / card.offsetWidth}, ${written.height / card.offsetHeight})` },
                        { transform: `translate(${home.x}px, ${home.y}px) scale(${home.scale}, ${home.scale})` },
                    ],
                    { duration: TIMING.move, easing: EASING.flight },
                )
                film.add(
                    card.querySelector('[data-morph]'),
                    [{ opacity: 1 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }],
                    { duration: TIMING.move, easing: 'ease-in' },
                )
            })
        }

        film?.seek(moment)
        setMeasured({ film, routes, sites, wires })
    }, [view, start, film, layers, tree, places, sizes, shelf])

    const motion = useMemo(() => ({
        film: start ? film : null,
        land: start && view.flights.length > 0 ? TIMING.flight : 0,
        targets: start ? view.flights.map(flight => flight.to) : [],
    }), [film, start, view])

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
            width: 5 * place.scale,
            isOver,
        }]
    })

    const routes = film && measured?.film === film ? measured.routes : []

    return (
        <StageMotionContext.Provider value={motion}>
            <div ref={sceneRef} className='absolute left-0 top-0'>
                <CallLines calls={lines} />

                {cards.map(({ layer, previous, marks, caller, isOver, was }) => (
                    <LayerCard
                        key={layer.id}
                        layer={layer}
                        previous={previous}
                        code={code}
                        metrics={metrics}
                        color={getLayerColor(layer.scopeIndex, maxScopeIndex)}
                        place={places.get(layer.id)?.card ?? { x: 0, y: 0, scale: 1 }}
                        height={sizes.get(layer.id)?.height ?? 0}
                        marks={marks}
                        caller={caller}
                        isOver={isOver}
                        was={was}
                    />
                ))}

                {view.objects.length > 0 && (
                    <ObjectsShelf objects={view.objects} previous={start?.objects ?? null} style={{ transform: `translate(${shelf.x}px, ${shelf.y}px)` }} />
                )}
                <ObjectWires wires={measured?.wires ?? []} />

                {routes.map((route, position) => <Pulses key={`pulses-${position}`} route={route} />)}
                {routes.map((route, position) => <Packet key={`packet-${position}`} route={route} fontSize={metrics.font} />)}
            </div>
        </StageMotionContext.Provider>
    )
}

export default Scene
