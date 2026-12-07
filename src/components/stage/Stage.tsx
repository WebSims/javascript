import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { collectTypes } from '@/core/stepViews'
import { buildRunTree } from '@/core/runTree'
import {
    Camera,
    CallPlace,
    Place,
    Point,
    Rect,
    SHELF,
    Size,
    clamp,
    countLines,
    fitCamera,
    getCardHeight,
    getFocusRect,
    getMetrics,
    getShelfSize,
    layoutShelf,
    layoutCalls,
    moveCamera,
    uniteRects,
    zoomCamera,
} from '@/components/stage/geometry'
import { TIMING, getPace, isMotionReduced } from '@/components/stage/motion'
import { SoundPlayer, createSoundPlayer, getCues, readSoundSetting, reverseCues, saveSoundSetting } from '@/components/stage/sound'
import Scene from '@/components/stage/Scene'
import TypeKey from '@/components/stage/TypeKey'

const NARROW_BELOW = 640
// Room kept free around what the camera shows: the key sits on top, and the buttons too, or at
// the bottom on a narrow screen.
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 24 },
    narrow: { x: 10, top: 42, bottom: 60 },
}
// The card the camera follows is never drawn bigger than this.
const MAX_CARD_SCALE = 1.3
// How much one notch of the mouse wheel zooms. A pinch on a trackpad sends smaller numbers.
const WHEEL_ZOOM = 0.0016
const PINCH_ZOOM = 0.01
// A flight of the camera is handed to the browser as this many positions along its path.
const FLIGHT_SAMPLES = 24

const ease = (amount: number) => amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2

const toTransform = (camera: Camera, stage: Size) =>
    `translate(${stage.width / 2 - camera.x * camera.zoom}px, ${stage.height / 2 - camera.y * camera.zoom}px) scale(${camera.zoom})`

const getMiddle = (points: Point[]): Point => ({
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
})

const getSpread = (points: Point[]) => points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0

// The run view: the whole run on one endless canvas. A camera follows the call that is running.
// The viewer can drag the canvas and zoom in and out; the player underneath moves through the steps.
const Stage: React.FC = () => {
    const { steps, stepViews, stepsCode, currentStep, simulatorError, astError, isPlaying, speed } = useSimulatorStore()
    const [sizeRef, stageSize] = useElementSize<HTMLDivElement>()
    const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null)
    const worldRef = useRef<HTMLDivElement>(null)
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 })
    const flightRef = useRef<{ animation: Animation, from: Camera, to: Camera } | null>(null)
    const pointersRef = useRef(new Map<number, Point>())
    const gestureRef = useRef<{ camera: Camera, middle: Point, spread: number } | null>(null)
    const hasCameraRef = useRef(false)
    const [isFollowing, setIsFollowing] = useState(true)
    const [isHeld, setIsHeld] = useState(false)
    const index = currentStep?.index ?? 0
    const view = currentStep ? stepViews[index] : undefined

    // Things animate when the viewer moves exactly one step, forward or back, every time.
    // Jumping further shows the result at once.
    const [lastMove, setLastMove] = useState({ index, by: 0, id: 0 })
    if (lastMove.index !== index) setLastMove({ index, by: index - lastMove.index, id: lastMove.id + 1 })
    const direction = lastMove.index !== index ? 0 : lastMove.by === 1 ? 1 : lastMove.by === -1 ? -1 : 0
    const isSequential = direction !== 0 && !isMotionReduced()

    const isNarrow = stageSize.width < NARROW_BELOW
    const margins = isNarrow ? MARGINS.narrow : MARGINS.wide
    const metrics = useMemo(() => getMetrics(stepsCode, isNarrow), [stepsCode, isNarrow])
    const maxScopeIndex = useMemo(() => Math.max(0, ...steps.map(step => step.scopeIndex)), [steps])
    const tree = useMemo(() => buildRunTree(stepViews), [stepViews])
    const pace = getPace(isPlaying, speed)

    // Everything the program will ever show is laid out once, so nothing on the canvas moves
    // while the program runs: only the camera does.
    const content = useMemo(() => {
        const sizes = new Map<number, Size>()
        tree.calls.forEach(call => sizes.set(call.id, {
            width: metrics.cardWidth,
            height: getCardHeight(countLines(stepsCode, call.codeRange), call.cellCount, metrics),
        }))
        const rootSize = tree.rootId !== null ? sizes.get(tree.rootId) : undefined
        const shelves = stepViews.map(item => getShelfSize(item.objects))
        const shelfSize = { width: Math.max(0, ...shelves.map(shelf => shelf.width)), height: Math.max(0, ...shelves.map(shelf => shelf.height)) }
        const hasShelf = shelfSize.height > 0

        const places: Map<number, CallPlace> = tree.rootId === null ? new Map() : layoutCalls(
            tree.rootId,
            id => tree.calls.get(id)?.children ?? [],
            id => {
                const size = sizes.get(id) ?? { width: metrics.cardWidth, height: 0 }
                if (id !== tree.rootId || !hasShelf) return size
                // The calls the main program makes stand under the objects too: beside the main
                // program on a wide screen, under it on a narrow one.
                return {
                    width: size.width,
                    height: metrics.isNarrow ? size.height + SHELF.gap + shelfSize.height : Math.max(size.height, shelfSize.height),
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
        const rects = [...(root ? [root.box] : []), ...(shelfRect ? [shelfRect] : [])]

        return {
            sizes,
            places,
            shelfPlace,
            shelfRect,
            bounds: rects.length > 0 ? uniteRects(rects) : { x: 0, y: 0, width: 1, height: 1 },
            smallest: Math.min(1, ...[...places.values()].map(place => place.card.scale)),
            types: collectTypes(stepViews),
        }
    }, [tree, stepViews, stepsCode, metrics])

    const overview = useMemo(() => fitCamera(content.bounds, stageSize, margins, 1.2), [content, stageSize, margins])
    const limits = useMemo(() => ({ min: overview.zoom * 0.4, max: 3 / content.smallest }), [overview, content])

    // The objects that this step made or changed, as boxes in the objects' column.
    const touched = useMemo(() => {
        const objects = view?.objects ?? []
        const before = new Set((stepViews[index - 1]?.objects ?? []).map(object => object.ref))
        const rects = layoutShelf(objects)
        return rects.filter((_, position) => !before.has(objects[position].ref) || objects[position].entries.some(entry => entry.changed))
    }, [view, stepViews, index])

    // What the camera shows when it follows the run: the call that is running now.
    const activeId = view?.layers[view.layers.length - 1]?.id ?? tree.rootId
    const target = useMemo(() => {
        const call = activeId !== null ? tree.calls.get(activeId) : undefined
        const place = call && content.places.get(call.id)?.card
        const size = call && content.sizes.get(call.id)
        if (!call || !place || !size) return overview
        // The calls it made come into view under it once the first of them has been made.
        const hasCalls = call.children.some(id => (tree.calls.get(id)?.firstStep ?? Infinity) <= index)
        const own = getFocusRect(place, size, call.parentId !== null, hasCalls)
        const isByObjects = call.parentId === null && content.shelfRect !== null
        // The objects stand beside the main program and belong in its view. On a narrow screen
        // they stand under it, and come into view when a step makes or changes one.
        const others = !isByObjects || !content.shelfRect ? [] : metrics.isNarrow ? touched.map(rect => ({ ...rect, x: rect.x + content.shelfPlace.x, y: rect.y + content.shelfPlace.y })) : [content.shelfRect]
        const rect = uniteRects([own, ...others])
        const maxZoom = MAX_CARD_SCALE / place.scale
        if (!isByObjects || !content.shelfRect || !metrics.isNarrow) return fitCamera(rect, stageSize, margins, maxZoom)
        // The room left under the main program on a narrow screen shows the objects under it.
        const zoom = Math.min(maxZoom, (stageSize.width - 2 * margins.x) / rect.width)
        const room = (stageSize.height - margins.top - margins.bottom) / zoom
        const bottom = content.shelfRect.y + content.shelfRect.height
        return fitCamera({ ...rect, height: Math.min(Math.max(rect.height, room), bottom - rect.y) }, stageSize, margins, maxZoom)
    }, [activeId, index, tree, content, touched, metrics.isNarrow, overview, stageSize, margins])

    // Every step forward can be heard, unless the viewer turned the sound off.
    const [isSoundOn, setIsSoundOn] = useState(readSoundSetting)
    const soundRef = useRef<SoundPlayer | null>(null)
    useEffect(() => {
        if (!isSoundOn || direction === 0 || !view) return
        soundRef.current ??= createSoundPlayer()
        const flight = isSequential ? TIMING.flight * pace : 0
        // A step back sounds like the step it undoes, turned around.
        soundRef.current.play(direction === 1
            ? getCues(view, stepViews[index - 1], { flight, isLastStep: index === stepViews.length - 1 })
            : reverseCues(getCues(stepViews[index + 1], view, { flight, isLastStep: false })))
        // Only a move to another step makes a sound, not a redraw of the same one.
    }, [lastMove.id]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => soundRef.current?.stop(), [])

    const handleSoundClick = () => {
        const isOn = !isSoundOn
        setIsSoundOn(isOn)
        saveSoundSetting(isOn)
        if (!isOn) soundRef.current?.stop()
        if (!isOn) soundRef.current = null
    }

    const stageSizeRef = useRef(stageSize)
    stageSizeRef.current = stageSize

    const showCamera = useCallback((camera: Camera) => {
        cameraRef.current = camera
        const world = worldRef.current
        if (!world) return
        world.style.transform = toTransform(camera, stageSizeRef.current)
        // Cards read this to know how small they are on the screen.
        world.style.setProperty('--zoom', String(camera.zoom))
    }, [])

    // Stops the camera where it is right now, in the middle of a flight.
    const stopCamera = useCallback(() => {
        const flight = flightRef.current
        if (!flight) return
        const progress = flight.animation.effect?.getComputedTiming().progress
        flight.animation.cancel()
        flightRef.current = null
        showCamera(moveCamera(flight.from, flight.to, ease(typeof progress === 'number' ? progress : 1)))
    }, [showCamera])

    const flyTo = useCallback((to: Camera, duration: number) => {
        stopCamera()
        const from = cameraRef.current
        const world = worldRef.current
        const isThere = Math.abs(from.x - to.x) < 0.01 && Math.abs(from.y - to.y) < 0.01 && Math.abs(from.zoom / to.zoom - 1) < 0.0001
        showCamera(to)
        if (!world || duration <= 0 || isThere || isMotionReduced()) return
        const frames = Array.from({ length: FLIGHT_SAMPLES + 1 }, (_, position) => ({
            transform: toTransform(moveCamera(from, to, ease(position / FLIGHT_SAMPLES)), stageSizeRef.current),
            offset: position / FLIGHT_SAMPLES,
        }))
        const animation = world.animate(frames, { duration, easing: 'linear' })
        flightRef.current = { animation, from, to }
        animation.finished
            .then(() => { if (flightRef.current?.animation === animation) flightRef.current = null })
            .catch(() => undefined)
    }, [showCamera, stopCamera])

    // Like the path of a presentation: every step brings the camera to the call that runs now.
    // In between, the viewer is free to look around.
    useLayoutEffect(() => {
        if (stageSize.width === 0) return
        if (!hasCameraRef.current) {
            hasCameraRef.current = true
            showCamera(isFollowing ? target : overview)
            return
        }
        if (isFollowing) flyTo(target, isSequential ? TIMING.camera * pace : TIMING.camera / 2)
        // `index` is listed so that every step brings the camera back, even inside the same call.
    }, [index, target, isFollowing]) // eslint-disable-line react-hooks/exhaustive-deps

    // The camera's place on the screen depends on the size of the screen.
    useLayoutEffect(() => {
        if (stageSize.width === 0 || !hasCameraRef.current) return
        stopCamera()
        showCamera(isFollowing ? target : cameraRef.current)
    }, [stageSize.width, stageSize.height]) // eslint-disable-line react-hooks/exhaustive-deps

    // The wheel zooms around the pointer. React listens passively, so this is a listener of its own.
    useEffect(() => {
        if (!stageNode) return
        const handleWheel = (event: WheelEvent) => {
            event.preventDefault()
            stopCamera()
            const box = stageNode.getBoundingClientRect()
            const point = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
            const camera = cameraRef.current
            const zoom = clamp(camera.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), limits.min, limits.max)
            showCamera(zoomCamera(camera, point, zoom))
        }
        stageNode.addEventListener('wheel', handleWheel, { passive: false })
        return () => stageNode.removeEventListener('wheel', handleWheel)
    }, [stageNode, limits, showCamera, stopCamera])

    const handleStageRef = useCallback((node: HTMLDivElement | null) => {
        setStageNode(node)
        sizeRef(node)
    }, [sizeRef])

    const errorMessage = astError || simulatorError
    if (errorMessage) {
        return (
            <div className='flex h-full items-center justify-center p-6'>
                <div role='alert' className='max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 text-slate-800'>
                    <h2 className='mb-2 text-lg font-semibold'>This code can't run in the simulator yet</h2>
                    <p className='font-mono text-sm text-red-700'>{errorMessage}</p>
                </div>
            </div>
        )
    }

    if (!view) {
        return <div className='flex h-full items-center justify-center text-slate-400'>Preparing the steps…</div>
    }

    // One finger or the mouse drags the canvas. Two fingers also zoom it.
    const startGesture = () => {
        const points = [...pointersRef.current.values()]
        gestureRef.current = points.length > 0 ? { camera: cameraRef.current, middle: getMiddle(points), spread: getSpread(points) } : null
    }

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button, [data-no-drag]')) return
        event.currentTarget.setPointerCapture(event.pointerId)
        stopCamera()
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        startGesture()
        setIsHeld(true)
    }

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const gesture = gestureRef.current
        if (!gesture || !pointersRef.current.has(event.pointerId)) return
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        const points = [...pointersRef.current.values()]
        const middle = getMiddle(points)
        const moved = {
            ...gesture.camera,
            x: gesture.camera.x - (middle.x - gesture.middle.x) / gesture.camera.zoom,
            y: gesture.camera.y - (middle.y - gesture.middle.y) / gesture.camera.zoom,
        }
        if (gesture.spread === 0) return showCamera(moved)
        const box = event.currentTarget.getBoundingClientRect()
        const point = { x: middle.x - box.left - box.width / 2, y: middle.y - box.top - box.height / 2 }
        showCamera(zoomCamera(moved, point, clamp(gesture.camera.zoom * (getSpread(points) / gesture.spread), limits.min, limits.max)))
    }

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        pointersRef.current.delete(event.pointerId)
        startGesture()
        if (pointersRef.current.size === 0) setIsHeld(false)
    }

    const handleFollowClick = () => {
        setIsFollowing(true)
        flyTo(target, TIMING.camera)
    }

    const handleOverviewClick = () => {
        setIsFollowing(false)
        flyTo(overview, TIMING.camera)
    }

    const description = `Canvas with every call so far. On the stack now, newest last: ${view.layers.map(layer => `${layer.title} is ${layer.status}`).join(', ')}.`

    return (
        <div
            ref={handleStageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={cn(
                'relative h-full touch-none select-none overflow-hidden bg-slate-100 bg-[radial-gradient(circle,_#cbd5e1_1px,_transparent_1.5px)] [background-size:28px_28px]',
                isHeld ? 'cursor-grabbing' : 'cursor-grab',
            )}
        >
            {stageSize.width > 0 && (
                <div ref={worldRef} role='group' aria-label={description} className='absolute left-0 top-0 origin-top-left [font-variant-ligatures:none]'>
                    <Scene
                        view={view}
                        cameFrom={isSequential ? stepViews[index - direction] ?? null : null}
                        direction={direction === -1 ? -1 : 1}
                        moveId={lastMove.id}
                        code={stepsCode}
                        metrics={metrics}
                        tree={tree}
                        places={content.places}
                        sizes={content.sizes}
                        shelf={content.shelfPlace}
                        maxScopeIndex={maxScopeIndex}
                        pace={pace}
                    />
                </div>
            )}

            <div className='absolute left-2 right-2 top-2 sm:right-56 sm:top-3 md:right-[27rem]'>
                <TypeKey types={content.types} />
            </div>

            <div className='absolute bottom-3 right-3 flex items-center gap-3 sm:bottom-auto sm:top-3'>
                <span className='hidden rounded-md bg-slate-100/85 px-2 py-1 text-xs text-slate-500 md:inline'>Drag to move · Scroll to zoom</span>
                <button
                    type='button'
                    aria-label='Sound'
                    aria-pressed={isSoundOn}
                    title={isSoundOn ? 'Sound is on' : 'Sound is off'}
                    onClick={handleSoundClick}
                    className={cn(
                        'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white/90 shadow-sm transition-colors hover:bg-slate-100',
                        isSoundOn ? 'text-slate-800' : 'text-slate-400',
                    )}
                >
                    {isSoundOn ? <Volume2 aria-hidden='true' className='h-4 w-4' /> : <VolumeX aria-hidden='true' className='h-4 w-4' />}
                </button>
                <div role='group' aria-label='Camera' className='flex cursor-default rounded-lg border border-slate-200 bg-white/90 p-0.5 text-sm shadow-sm'>
                    <button
                        type='button'
                        aria-pressed={isFollowing}
                        onClick={handleFollowClick}
                        className={cn('rounded-md px-3 py-1 transition-colors', isFollowing ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
                    >
                        Follow
                    </button>
                    <button
                        type='button'
                        aria-pressed={!isFollowing}
                        onClick={handleOverviewClick}
                        className={cn('rounded-md px-3 py-1 transition-colors', !isFollowing ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
                    >
                        Overview
                    </button>
                </div>
            </div>

            {view.output.length > 0 && (
                <div data-no-drag='' className='absolute bottom-3 left-3 max-w-sm cursor-default rounded-xl border border-slate-200 bg-white/95 p-3 shadow'>
                    <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
                    <pre className='whitespace-pre-wrap font-mono text-sm text-slate-800'>{view.output.join('\n')}</pre>
                </div>
            )}
        </div>
    )
}

export default Stage
