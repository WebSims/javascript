import React, { useMemo, useRef, useState } from 'react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { collectTypes } from '@/core/stepViews'
import { centerStack, clamp, countLines, frameStage, getCardHeight, getMetrics, getShelfSize, getSpacing } from '@/components/stage/geometry'
import { getPace, isMotionReduced } from '@/components/stage/motion'
import Scene from '@/components/stage/Scene'
import TypeKey from '@/components/stage/TypeKey'

type Camera = {
    // how far the viewer has walked around the stack, in degrees
    turn: number
    // how far the stack leans back, in degrees
    tilt: number
    zoom: number
}

type ViewName = 'front' | 'angled' | 'side'

const VIEWS: Record<ViewName, { label: string, camera: Camera }> = {
    front: { label: 'Front', camera: { turn: 0, tilt: 0, zoom: 1 } },
    angled: { label: 'Angled', camera: { turn: -24, tilt: 10, zoom: 0.92 } },
    side: { label: 'Side', camera: { turn: -46, tilt: 5, zoom: 0.9 } },
}

const NARROW_BELOW = 640
// Room kept free around the stack: the key sits on top, and the view buttons too, or at the
// bottom on a narrow screen.
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 20 },
    narrow: { x: 10, top: 42, bottom: 56 },
}
const PERSPECTIVE = 2200
const MAX_TURN = 65
const DRAG_TURN = 0.3
const DRAG_TILT = 0.2

const isSameCamera = (a: Camera, b: Camera) => a.turn === b.turn && a.tilt === b.tilt && a.zoom === b.zoom

// The run view: the program as a stack of layers in 3D, drawn with CSS transforms.
// The viewer can drag to walk around the stack; the player underneath moves through the steps.
const Stage: React.FC = () => {
    const { steps, stepViews, stepsCode, currentStep, simulatorError, astError, isPlaying, speed } = useSimulatorStore()
    const [stageRef, stageSize] = useElementSize<HTMLDivElement>()
    const [camera, setCamera] = useState<Camera>(VIEWS.front.camera)
    const [isHeld, setIsHeld] = useState(false)
    const dragRef = useRef<{ x: number, y: number, camera: Camera } | null>(null)
    const index = currentStep?.index ?? 0
    const view = currentStep ? stepViews[index] : undefined

    // Things only animate when the viewer moves one step forward; jumping around shows the result at once.
    const [lastMove, setLastMove] = useState({ index, isSequential: false })
    if (lastMove.index !== index) setLastMove({ index, isSequential: index === lastMove.index + 1 })
    const isSequential = lastMove.index === index && lastMove.isSequential && !isMotionReduced()

    const isNarrow = stageSize.width < NARROW_BELOW
    const metrics = useMemo(() => getMetrics(stepsCode, isNarrow), [stepsCode, isNarrow])
    const maxScopeIndex = useMemo(() => Math.max(0, ...steps.map(step => step.scopeIndex)), [steps])

    // Everything the program will ever show, so the cards and the view keep their size while it runs.
    const content = useMemo(() => {
        const cells = new Map<number, { lines: number, cells: number }>()
        stepViews.forEach(item => item.layers.forEach(layer => {
            const known = cells.get(layer.id)
            cells.set(layer.id, {
                lines: countLines(stepsCode, layer.codeRange),
                cells: Math.max(known?.cells ?? 0, layer.memory.length),
            })
        }))
        const heights = new Map([...cells].map(([id, size]) => [id, getCardHeight(size.lines, size.cells, metrics)]))
        const cardHeight = Math.max(0, ...heights.values())
        const shelves = stepViews.map(item => getShelfSize(item.objects, cardHeight, metrics.isNarrow))
        return {
            heights,
            cardHeight,
            maxLayers: Math.max(1, ...stepViews.map(item => item.layers.length)),
            types: collectTypes(stepViews),
            shelf: { width: Math.max(0, ...shelves.map(shelf => shelf.width)), height: Math.max(0, ...shelves.map(shelf => shelf.height)) },
        }
    }, [stepViews, stepsCode, metrics])

    const frame = useMemo(() => frameStage(
        stageSize,
        { cardWidth: metrics.cardWidth, cardHeight: content.cardHeight, maxLayers: content.maxLayers, shelf: content.shelf },
        isNarrow ? MARGINS.narrow : MARGINS.wide,
    ), [stageSize, metrics, content, isNarrow])

    const spacing = useMemo(() => getSpacing(camera.turn), [camera.turn])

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

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button, [data-no-drag]')) return
        event.currentTarget.setPointerCapture(event.pointerId)
        dragRef.current = { x: event.clientX, y: event.clientY, camera }
        setIsHeld(true)
    }

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current
        if (!drag) return
        setCamera({
            ...drag.camera,
            turn: clamp(drag.camera.turn + (event.clientX - drag.x) * DRAG_TURN, -MAX_TURN, MAX_TURN),
            tilt: clamp(drag.camera.tilt - (event.clientY - drag.y) * DRAG_TILT, -12, 40),
        })
    }

    const handlePointerUp = () => {
        dragRef.current = null
        setIsHeld(false)
    }

    const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
        const factor = event.deltaY < 0 ? 1.08 : 0.92
        setCamera(current => ({ ...current, zoom: clamp(current.zoom * factor, 0.5, 2.5) }))
    }

    const handleViewChange = (name: ViewName) => setCamera(VIEWS[name].camera)

    const margins = isNarrow ? MARGINS.narrow : MARGINS.wide
    const centerY = margins.top + (stageSize.height - margins.top - margins.bottom) / 2
    // The layers that stand now stay in the middle of the screen, from the first step to the
    // deepest call, and turn around their own middle.
    const { lift, pivot } = centerStack(frame, view.layers.length, spacing)
    const world = [
        `translate(${stageSize.width / 2}px, ${centerY}px)`,
        `scale(${frame.scale * camera.zoom})`,
        `translateY(${-lift}px)`,
        `translateZ(${-pivot}px)`,
        `rotateX(${camera.tilt}deg)`,
        `rotateY(${camera.turn}deg)`,
        `translateZ(${pivot}px)`,
    ].join(' ')
    const description = `Stack of layers, newest in front: ${[...view.layers].reverse().map(layer => `${layer.title} is ${layer.status}`).join(', ')}.`

    return (
        <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className={cn(
                'relative h-full touch-none select-none overflow-hidden bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#eef2f7_55%,_#e2e8f0_100%)]',
                isHeld ? 'cursor-grabbing' : 'cursor-grab',
            )}
            style={{ perspective: `${PERSPECTIVE}px`, perspectiveOrigin: `50% ${centerY}px` }}
        >
            {stageSize.width > 0 && (
                <div
                    role='group'
                    aria-label={description}
                    className='absolute left-0 top-0 [font-variant-ligatures:none] [transform-style:preserve-3d]'
                    style={{ transform: world, transition: isHeld ? 'none' : 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                    <Scene
                        view={view}
                        previous={isSequential ? stepViews[index - 1] ?? null : null}
                        code={stepsCode}
                        metrics={metrics}
                        frame={frame}
                        spacing={spacing}
                        heights={content.heights}
                        maxCardHeight={content.cardHeight}
                        maxScopeIndex={maxScopeIndex}
                        isHeld={isHeld}
                        pace={getPace(isPlaying, speed)}
                    />
                </div>
            )}

            <div className='absolute left-2 right-2 top-2 sm:right-56 sm:top-3 md:right-[26rem]'>
                <TypeKey types={content.types} />
            </div>

            <div className='absolute bottom-3 right-3 flex items-center gap-3 sm:bottom-auto sm:top-3'>
                <span className='hidden text-xs text-slate-400 md:inline'>Drag to turn · Scroll to zoom</span>
                <div role='group' aria-label='View' className='flex cursor-default rounded-lg border border-slate-200 bg-white/90 p-0.5 text-sm shadow-sm'>
                    {(Object.keys(VIEWS) as ViewName[]).map(name => (
                        <button
                            key={name}
                            type='button'
                            aria-pressed={isSameCamera(camera, VIEWS[name].camera)}
                            onClick={() => handleViewChange(name)}
                            className={cn(
                                'rounded-md px-3 py-1 transition-colors',
                                isSameCamera(camera, VIEWS[name].camera) ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100',
                            )}
                        >
                            {VIEWS[name].label}
                        </button>
                    ))}
                </div>
            </div>

            {view.output.length > 0 && (
                <div className='absolute bottom-3 left-3 max-w-sm cursor-default rounded-xl border border-slate-200 bg-white/95 p-3 shadow'>
                    <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
                    <pre className='whitespace-pre-wrap font-mono text-sm text-slate-800'>{view.output.join('\n')}</pre>
                </div>
            )}
        </div>
    )
}

export default Stage
