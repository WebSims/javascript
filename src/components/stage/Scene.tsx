import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Anchor, Layer, StepView } from '@/core/stepViews'
import { Frame, Metrics, Point, Range, SHELF, Spacing, getCardPosition, getVisibleHeight, layoutShelf } from '@/components/stage/geometry'
import { Box, findAnchor, getBoxWithin, getFocusBox } from '@/components/stage/anchors'
import { EASING, StageMotionContext, TIMING } from '@/components/stage/motion'
import { getLayerColor } from '@/components/stage/colors'
import LayerCard from '@/components/stage/LayerCard'
import ObjectsShelf from '@/components/stage/ObjectsShelf'
import { FlightToken, Route, Spot, Trail } from '@/components/stage/Flights'

type SceneProps = {
    view: StepView
    // The step before this one, when the viewer just moved one step forward. Only then do things animate.
    previous: StepView | null
    code: string
    metrics: Metrics
    frame: Frame
    spacing: Spacing
    // How tall each layer's card is, by layer id.
    heights: Map<number, number>
    maxCardHeight: number
    maxScopeIndex: number
    isHeld: boolean
    pace: number
}

const isSameRange = (a: Range, b: Range) => a[0] === b[0] && a[1] === b[1]

const isWithin = (inner: Range, outer: Range) => inner[0] >= outer[0] && inner[1] <= outer[1]

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A function call opens: its card grows out of the call in the caller's code.
// A function call closes: its card shrinks back into that call, where its answer lands.
const morphCard = (card: HTMLElement, site: Box, at: Point, home: Point, mode: 'open' | 'close', duration: number) => {
    const small = `translate3d(${at.x + site.x}px, ${at.y + site.y}px, ${at.z + 2}px) scale(${site.width / card.offsetWidth}, ${site.height / card.offsetHeight})`
    const full = `translate3d(${home.x}px, ${home.y}px, ${home.z}px) scale(1, 1)`
    const cover = card.querySelector<HTMLElement>('[data-morph]')

    if (mode === 'open') {
        return [
            card.animate([{ transform: small }, { transform: full }], { duration, easing: EASING.flight }),
            cover?.animate([{ opacity: 1 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration, easing: 'ease-in' }),
        ]
    }
    return [
        card.animate(
            [{ transform: full, opacity: 1 }, { transform: small, opacity: 1, offset: 0.9 }, { transform: small, opacity: 0 }],
            { duration, easing: EASING.flight, fill: 'forwards' },
        ),
        cover?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration * 0.8, easing: 'ease-in', fill: 'forwards' }),
    ]
}

// Everything that stands in the 3D scene: one card per layer, the objects beside them,
// and the values that fly between them.
const Scene: React.FC<SceneProps> = ({ view, previous, code, metrics, frame, spacing, heights, maxCardHeight, maxScopeIndex, isHeld, pace }) => {
    const sceneRef = useRef<HTMLDivElement>(null)
    const [landedStep, setLandedStep] = useState(-1)
    const [routes, setRoutes] = useState<{ step: number, items: Route[] } | null>(null)
    const isAnimated = previous !== null
    const isTakingOff = isAnimated && view.flights.length > 0 && landedStep !== view.index
    const leaving = isAnimated ? view.leaving : null
    const count = view.layers.length
    const frontHeight = heights.get(view.layers[count - 1]?.id) ?? maxCardHeight

    // The newest values for the effects below, which must not run again when only these change.
    const latest = useRef({ frame, spacing, pace })
    latest.current = { frame, spacing, pace }

    const cards = useMemo(() => {
        // While a value flies toward the code, the code still shows what was there before.
        // The value takes its place when it lands.
        const incoming = isTakingOff ? view.flights.map(flight => flight.to) : []
        const anchors = view.flights.flatMap(flight => [flight.from, flight.to])
        const isAwaited = (layer: Layer, range: Range) => incoming.some(target =>
            target.place === 'code' && target.layerId === layer.id && isSameRange(target.range, range)
        )
        const toCard = (layer: Layer, isLeaving: boolean) => ({
            layer: {
                ...layer,
                subs: [
                    ...layer.subs.filter(sub => !isAwaited(layer, sub.range)),
                    // What the awaited value will cover is still in view until it lands.
                    ...layer.covered.filter(sub => layer.subs.some(outer => isAwaited(layer, outer.range) && isWithin(sub.range, outer.range))),
                ],
            },
            marks: anchors.flatMap(anchor => anchor.layerId === layer.id && 'range' in anchor ? [anchor.range] : []),
            distance: isLeaving ? 0 : count - 1 - layer.depth,
            isLeaving,
        })
        return [...view.layers.map(layer => toCard(layer, false)), ...(leaving ? [toCard(leaving, true)] : [])]
    }, [view, leaving, isTakingOff, count])

    // Finds where each flight starts and ends, once the cards of this step are laid out.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene) return
        const locate = (anchor: Anchor): Spot | null => {
            const layer = view.layers.find(item => item.id === anchor.layerId)
            const isLeaving = !layer && leaving?.id === anchor.layerId
            const card = scene.querySelector<HTMLElement>(`[data-layer="${anchor.layerId}"]`)
            const element = card && findAnchor(card, anchor)
            if (!card || !element || (!layer && !isLeaving)) return null
            const at = getCardPosition(layer ? count - 1 - layer.depth : 0, spacing, frame)
            const box = getBoxWithin(element, card)
            return { x: at.x + box.x + box.width / 2, y: at.y + box.y + box.height / 2, z: at.z + box.lift, width: box.width, height: box.height }
        }
        const items = view.flights.flatMap(flight => {
            const from = locate(flight.from)
            const to = locate(flight.to)
            return from && to ? [{ flight, from, to }] : []
        })
        setRoutes({ step: view.index, items })
    }, [view, leaving, count, frame, spacing])

    // Nothing to wait for when a flight has no visible start or end.
    useEffect(() => {
        if (isTakingOff && routes?.step === view.index && routes.items.length === 0) setLandedStep(view.index)
    }, [isTakingOff, routes, view.index])

    // Opens the card of a call that just started, and closes the card of a call that just finished.
    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene || !previous) return
        const front = getCardPosition(0, latest.current.spacing, latest.current.frame)
        const duration = TIMING.move * latest.current.pace
        const cardOf = (layer: Layer | undefined) => layer ? scene.querySelector<HTMLElement>(`[data-layer="${layer.id}"]`) : null
        const animations: (Animation | undefined)[] = []

        const known = new Set(previous.layers.map(layer => layer.id))
        view.layers.filter(layer => layer.depth > 0 && !known.has(layer.id)).forEach(layer => {
            const card = cardOf(layer)
            const callerCard = cardOf(view.layers[layer.depth - 1])
            const site = callerCard && getFocusBox(callerCard)
            const home = getCardPosition(view.layers.length - 1 - layer.depth, latest.current.spacing, latest.current.frame)
            // The caller stood in front when it made the call, so that is where the new card comes from.
            if (card && site) animations.push(...morphCard(card, site, front, home, 'open', duration))
        })

        if (view.leaving) {
            const card = cardOf(view.leaving)
            const callerCard = cardOf(view.layers[view.layers.length - 1])
            const site = callerCard && getFocusBox(callerCard)
            if (card && site) animations.push(...morphCard(card, site, front, front, 'close', duration))
        }
        return () => cancelAll(animations)
    }, [view, previous])

    const motion = useMemo(() => ({
        isAnimated,
        isFlying: isTakingOff,
        targets: isTakingOff ? view.flights.map(flight => flight.to) : [],
        pace,
    }), [isAnimated, isTakingOff, view, pace])

    const shelfStyle: React.CSSProperties = metrics.isNarrow
        ? { transform: `translate3d(${frame.left}px, ${frame.top + maxCardHeight + SHELF.gap}px, 0)`, width: metrics.cardWidth }
        : { transform: `translate3d(${frame.left + metrics.cardWidth + SHELF.gap}px, ${frame.top}px, 0)` }

    const shownRoutes = routes?.step === view.index ? routes.items : []
    // A trail is drawn only where all of it can be seen: on one card that is still there.
    const trails = shownRoutes.filter(({ flight }) => flight.from.layerId === flight.to.layerId && flight.from.layerId !== leaving?.id)
    const handleLand = () => setLandedStep(view.index)

    return (
        <StageMotionContext.Provider value={motion}>
            <div ref={sceneRef} className='absolute left-0 top-0 [transform-style:preserve-3d]'>
                {cards.map(({ layer, marks, distance, isLeaving }) => {
                    const height = heights.get(layer.id) ?? maxCardHeight
                    const position = getCardPosition(distance, spacing, frame)
                    return (
                        <LayerCard
                            key={layer.id}
                            layer={layer}
                            previous={previous?.layers.find(item => item.id === layer.id) ?? null}
                            code={code}
                            metrics={metrics}
                            color={getLayerColor(layer.scopeIndex, maxScopeIndex)}
                            position={isLeaving ? { ...position, z: position.z + 2 } : position}
                            height={height}
                            visibleHeight={isLeaving ? height : getVisibleHeight(height, frontHeight, distance, spacing)}
                            marks={marks}
                            isLeaving={isLeaving}
                            isHeld={isHeld}
                        />
                    )
                })}

                {view.objects.length > 0 && (
                    <ObjectsShelf
                        columns={metrics.isNarrow ? [view.objects] : layoutShelf(view.objects, maxCardHeight)}
                        isNarrow={metrics.isNarrow}
                        style={shelfStyle}
                    />
                )}

                {trails.map((route, position) => (
                    <Trail key={`trail-${view.index}-${position}`} route={route} lineHeight={metrics.line} isDrawing={isTakingOff} />
                ))}
                {isTakingOff && shownRoutes.map((route, position) => (
                    <FlightToken key={`token-${view.index}-${position}`} route={route} fontSize={metrics.font} onLand={handleLand} />
                ))}
            </div>
        </StageMotionContext.Provider>
    )
}

export default Scene
