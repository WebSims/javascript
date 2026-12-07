import React, { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import LayerPlate from '@/components/stage/LayerPlate'
import ObjectsLayer from '@/components/stage/ObjectsLayer'

type Camera = 'front' | 'angled' | 'side'

// y and z move each older layer up and back; turn is how far the camera turns around the stack.
const CAMERAS: Record<Camera, { label: string, tilt: number, turn: number, y: number, z: number }> = {
    front: { label: 'Front', tilt: 0, turn: 0, y: -52, z: -110 },
    angled: { label: 'Angled', tilt: 20, turn: -22, y: -64, z: -170 },
    side: { label: 'Side', tilt: 8, turn: -42, y: -22, z: -230 },
}

const FRONT_PLATE_HEIGHT = 360

const LEAVING_TRANSFORM = 'translateX(-50%) translate3d(0, -240px, 220px)'

const Stage: React.FC = () => {
    const { stepViews, stepsCode, currentStep, simulatorError, astError } = useSimulatorStore()
    const [camera, setCamera] = useState<Camera>('front')
    const [stageRef, stageSize] = useElementSize<HTMLDivElement>()
    const view = currentStep ? stepViews[currentStep.index] : undefined
    const maxDepth = useMemo(() => Math.max(0, ...stepViews.map(item => item.layers.length - 1)), [stepViews])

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

    const { y, z, tilt, turn } = CAMERAS[camera]
    const count = view.layers.length
    const stackHeight = FRONT_PLATE_HEIGHT + (count - 1) * Math.abs(y) * 0.8
    const top = Math.max(24 + (count - 1) * Math.abs(y) * 0.8, (stageSize.height - stackHeight) / 2 + (count - 1) * Math.abs(y) * 0.8)
    // Keeps the middle of the stack in the middle of the screen when the camera turns
    const shiftX = -((count - 1) * Math.abs(z) * Math.sin((Math.abs(turn) * Math.PI) / 180)) / 2
    const scene = `translateX(${shiftX}px) rotateX(${tilt}deg) rotateY(${turn}deg)`

    const getTransform = (distance: number) =>
        `translateX(-50%) translate3d(0, ${top + distance * y}px, ${distance * z}px)`

    const handleCameraChange = (next: Camera) => setCamera(next)

    return (
        <div
            ref={stageRef}
            className='relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#eef2f7_55%,_#e2e8f0_100%)]'
            style={{ perspective: '1800px', perspectiveOrigin: '50% 10%' }}
        >
            <div role='group' aria-label='Camera' className='absolute bottom-3 right-3 z-50 flex rounded-lg sm:bottom-auto sm:top-3 border border-slate-200 bg-white/90 p-0.5 text-sm shadow-sm'>
                {(Object.keys(CAMERAS) as Camera[]).map(option => (
                    <button
                        key={option}
                        type='button'
                        aria-pressed={camera === option}
                        onClick={() => handleCameraChange(option)}
                        className={cn('rounded-md px-3 py-1 transition-colors', camera === option ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
                    >
                        {CAMERAS[option].label}
                    </button>
                ))}
            </div>

            <div
                className='absolute inset-0'
                style={{ transformStyle: 'preserve-3d', transform: scene, transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
                {view.layers.map(layer => {
                    const distance = count - 1 - layer.depth
                    return (
                        <LayerPlate
                            key={layer.id}
                            layer={layer}
                            code={stepsCode}
                            maxDepth={maxDepth}
                            transform={getTransform(distance)}
                            opacity={1}
                        />
                    )
                })}
                {view.leaving && (
                    <LayerPlate
                        key={view.leaving.id}
                        layer={view.leaving}
                        code={stepsCode}
                        maxDepth={maxDepth}
                        transform={LEAVING_TRANSFORM}
                        opacity={0}
                        isLeaving
                    />
                )}
                {view.objects.length > 0 && <ObjectsLayer objects={view.objects} />}
            </div>

            {view.output.length > 0 && (
                <div className='absolute bottom-3 left-3 z-50 max-w-sm rounded-xl border border-slate-200 bg-white/95 p-3 shadow'>
                    <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
                    <pre className='whitespace-pre-wrap font-mono text-sm text-slate-800'>{view.output.join('\n')}</pre>
                </div>
            )}
        </div>
    )
}

export default Stage
