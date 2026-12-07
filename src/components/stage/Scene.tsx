import React, { useEffect, useMemo, useState } from 'react'
import { Anchor, Layer, StepView } from '@/core/stepViews'
import { Metrics, SLAB, SlabLayout, Vec3, layoutObjects, layoutSlab, resolveAnchor, toWorld } from '@/components/stage/layout'
import { StageMotionContext } from '@/components/stage/motion'
import { getLayerColor } from '@/components/stage/colors'
import Slab from '@/components/stage/Slab'
import FlightToken from '@/components/stage/FlightToken'
import CameraRig from '@/components/stage/CameraRig'
import ObjectsShelf from '@/components/stage/ObjectsShelf'

type SceneProps = {
    view: StepView
    code: string
    metrics: Metrics
    maxScopeIndex: number
    isSequential: boolean
    bounds: { min: Vec3, max: Vec3 }
    stackDepth: number
    shift: Vec3
    resetCount: number
}

// Only the top slabs can be read: the rest are covered, so their code is not drawn.
const SLABS_WITH_CODE = 3

type PlacedLayer = { layer: Layer, layout: SlabLayout, isLeaving: boolean }

const Scene: React.FC<SceneProps> = ({ view, code, metrics, maxScopeIndex, isSequential, bounds, stackDepth, shift, resetCount }) => {
    const [landedStep, setLandedStep] = useState(-1)
    const isTakingOff = isSequential && view.flights.length > 0 && landedStep !== view.index

    // While a value flies toward the code, the code still shows what was there before.
    // The value takes its place when it lands.
    const placed = useMemo(() => {
        const incoming = isTakingOff ? view.flights.map(flight => flight.to) : []
        const isIncoming = (layerId: number, range: [number, number]) => incoming.some(target =>
            target.place === 'code' && target.layerId === layerId && target.range[0] === range[0] && target.range[1] === range[1]
        )
        const place = (layer: Layer, isLeaving: boolean): PlacedLayer => {
            const shown = { ...layer, subs: layer.subs.filter(sub => !isIncoming(layer.id, sub.range)) }
            return { layer: shown, layout: layoutSlab(shown, code, metrics), isLeaving }
        }
        const layers = view.layers.map(layer => place(layer, false))
        if (view.leaving) layers.push(place(view.leaving, true))
        return layers
    }, [view, code, metrics, isTakingOff])

    const flights = useMemo(() => {
        const locate = (anchor: Anchor): Vec3 | null => {
            const item = placed.find(({ layer }) => layer.id === anchor.layerId)
            if (!item) return null
            const spot = resolveAnchor(anchor, item.layout, metrics)
            return spot ? toWorld(item.layer.depth, item.layout.depth, spot.u, spot.v, 0.1) : null
        }
        return view.flights.flatMap(flight => {
            const from = locate(flight.from)
            const to = locate(flight.to)
            return from && to ? [{ flight, from, to }] : []
        })
    }, [view, placed, metrics])

    const motion = useMemo(() => ({
        isFlying: isTakingOff && flights.length > 0,
        targets: flights.map(({ flight }) => flight.to),
    }), [isTakingOff, flights])

    // Nothing to wait for when a flight has no visible start or end.
    useEffect(() => {
        if (isTakingOff && flights.length === 0) setLandedStep(view.index)
    }, [isTakingOff, flights, view.index])

    const cards = useMemo(() => layoutObjects(view.objects, stackDepth), [view.objects, stackDepth])

    const handleLand = () => setLandedStep(view.index)

    return (
        <StageMotionContext.Provider value={motion}>
            <ambientLight intensity={2.1} />
            <directionalLight
                position={[-7, 16, 8]}
                intensity={1.35}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-bias={-0.0004}
                shadow-normalBias={0.02}
                shadow-camera-left={-16}
                shadow-camera-right={16}
                shadow-camera-top={16}
                shadow-camera-bottom={-16}
                shadow-camera-near={1}
                shadow-camera-far={60}
            />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -SLAB.thickness, 0]} receiveShadow>
                <planeGeometry args={[120, 120]} />
                <shadowMaterial transparent opacity={0.1} />
            </mesh>

            {placed.map(({ layer, layout, isLeaving }) => (
                <Slab
                    key={layer.id}
                    layer={layer}
                    layout={layout}
                    metrics={metrics}
                    color={getLayerColor(layer.scopeIndex, maxScopeIndex)}
                    isLeaving={isLeaving}
                    isAnimated={isSequential}
                    hasCode={isLeaving || layer.depth >= view.layers.length - SLABS_WITH_CODE}
                />
            ))}

            {flights.map(({ flight, from, to }, position) => (
                <FlightToken
                    key={`${view.index}-${position}`}
                    text={flight.text}
                    objectRef={flight.ref}
                    from={from}
                    to={to}
                    size={metrics.font}
                    stays={flight.stays}
                    isAnimated={isSequential}
                    onLand={handleLand}
                />
            ))}

            <ObjectsShelf cards={cards} />

            <CameraRig bounds={bounds} shift={shift} resetCount={resetCount} />
        </StageMotionContext.Provider>
    )
}

export default Scene
