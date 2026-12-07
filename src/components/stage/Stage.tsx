import React, { useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { RotateCcwIcon } from 'lucide-react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { SLAB, Vec3, getMetrics, getObjectsBounds, getSlabDepth, getStackBounds, layoutObjects, mergeBounds } from '@/components/stage/layout'
import Scene from '@/components/stage/Scene'

// The camera frames this many layers. A deeper stack makes the camera follow the top.
const FRAMED_LAYERS = 6

const canDraw3D = () => {
    try {
        const canvas = document.createElement('canvas')
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    } catch {
        return false
    }
}

const Stage: React.FC = () => {
    const { steps, stepViews, stepsCode, currentStep, simulatorError, astError } = useSimulatorStore()
    const [resetCount, setResetCount] = useState(0)
    const [has3D] = useState(canDraw3D)
    const index = currentStep?.index ?? 0
    const view = currentStep ? stepViews[index] : undefined

    // Values only fly when the viewer moves one step forward; jumping around shows the result at once.
    const [lastMove, setLastMove] = useState({ index, isSequential: false })
    if (lastMove.index !== index) setLastMove({ index, isSequential: index === lastMove.index + 1 })
    const isSequential = lastMove.index === index && lastMove.isSequential

    const metrics = useMemo(() => getMetrics(stepsCode), [stepsCode])
    const maxScopeIndex = useMemo(() => Math.max(0, ...steps.map(step => step.scopeIndex)), [steps])

    // The camera frames everything the program will ever show, so it stays still while the stack grows.
    const { bounds, stackDepth } = useMemo(() => {
        const slabs = stepViews.flatMap(item => item.layers)
            .filter(layer => layer.depth < FRAMED_LAYERS)
            .map(layer => ({ depth: layer.depth, slabDepth: getSlabDepth(stepsCode, layer.codeRange, metrics) }))
        const stack = getStackBounds(slabs)
        const depth = -stack.min[2]
        const mostObjects = stepViews.reduce<typeof stepViews[number] | null>(
            (most, item) => !most || item.objects.length >= most.objects.length ? item : most, null
        )
        const objects = getObjectsBounds(layoutObjects(mostObjects?.objects ?? [], depth))
        return { bounds: mergeBounds(stack, objects), stackDepth: depth }
    }, [stepViews, stepsCode, metrics])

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

    if (!has3D) {
        return (
            <div className='flex h-full items-center justify-center p-6'>
                <p role='alert' className='max-w-md text-center text-slate-600'>
                    This view needs 3D graphics (WebGL), and this browser has it turned off.
                </p>
            </div>
        )
    }

    const extraLayers = Math.max(0, view.layers.length - FRAMED_LAYERS)
    const shift: Vec3 = [0, extraLayers * SLAB.thickness, -extraLayers * SLAB.lip]
    const description = `3D stack of layers, newest on top: ${view.layers.map(layer => `${layer.title} is ${layer.status}`).join(', ')}.`

    const handleResetView = () => setResetCount(count => count + 1)

    return (
        <div className='relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_center,_#f1f5f9_0%,_#e2e8f0_60%,_#cbd5e1_100%)]'>
            <div role='img' aria-label={description} className='h-full w-full touch-none'>
                <Canvas shadows flat frameloop='demand' dpr={[1, 2]} camera={{ fov: 12, near: 1, far: 600, position: [0, 60, 40] }}>
                    <Scene
                        view={view}
                        code={stepsCode}
                        metrics={metrics}
                        maxScopeIndex={maxScopeIndex}
                        isSequential={isSequential}
                        bounds={bounds}
                        stackDepth={stackDepth}
                        shift={shift}
                        resetCount={resetCount}
                    />
                </Canvas>
            </div>

            <div className='pointer-events-none absolute right-3 top-3 flex items-center gap-3'>
                <span className='hidden text-xs text-slate-400 sm:inline'>Drag to turn · Scroll to zoom</span>
                <button
                    type='button'
                    onClick={handleResetView}
                    aria-label='Reset view'
                    className='pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-sm text-slate-600 shadow-sm transition-colors hover:bg-slate-100'
                >
                    <RotateCcwIcon size={14} />
                    Reset view
                </button>
            </div>

            {view.output.length > 0 && (
                <div className='absolute bottom-3 left-3 max-w-sm rounded-xl border border-slate-200 bg-white/95 p-3 shadow'>
                    <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
                    <pre className='whitespace-pre-wrap font-mono text-sm text-slate-800'>{view.output.join('\n')}</pre>
                </div>
            )}
        </div>
    )
}

export default Stage
