import React from 'react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { toCameraTransform } from '@/components/stage/geometry'
import { getCameraAt, useCanvas } from '@/components/stage/canvas'
import Scene from '@/components/stage/Scene'

type SnapshotProps = {
    // the step to show
    index: number
    width: number
    height: number
}

// The snapshot is a miniature of a screen this wide, so it frames a step the way the canvas does.
const SCREEN_WIDTH = 880
const MARGINS = { x: 20, top: 20, bottom: 20 }

// A small still of the canvas at one step, as the camera would show it there. The step slider
// shows it under the pointer, like the preview on the timeline of a video.
const Snapshot: React.FC<SnapshotProps> = ({ index, width, height }) => {
    // Small as it is, it shows the canvas as a wide screen does.
    const canvas = useCanvas(false)
    const view = canvas.views[index]
    if (!view) return null
    const shrink = width / SCREEN_WIDTH
    const screen = { width: SCREEN_WIDTH, height: height / shrink }
    const camera = getCameraAt(canvas, index, screen, MARGINS)

    return (
        <div aria-hidden='true' className='relative overflow-hidden bg-slate-100' style={{ width, height }}>
            <div
                className='absolute left-0 top-0 origin-top-left bg-[radial-gradient(circle,_#cbd5e1_1px,_transparent_1.5px)] [background-size:28px_28px]'
                style={{ ...screen, transform: `scale(${shrink})` }}
            >
                <div
                    className='absolute left-0 top-0 origin-top-left [font-variant-ligatures:none]'
                    style={{ transform: toCameraTransform(camera, screen), '--zoom': camera.zoom } as React.CSSProperties}
                >
                    <Scene
                        view={view}
                        before={null}
                        film={null}
                        code={canvas.code}
                        metrics={canvas.metrics}
                        tree={canvas.tree}
                        places={canvas.places}
                        sizes={canvas.sizes}
                        shelf={canvas.shelfPlace}
                        maxScopeIndex={canvas.maxScopeIndex}
                    />
                </div>
            </div>
        </div>
    )
}

export default Snapshot
