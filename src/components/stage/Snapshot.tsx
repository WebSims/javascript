import React, { useMemo } from 'react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { MAIN_ORIGIN, getOriginAt, isNearOrigin, seeCameraFrom, seePlaceFrom, toCameraTransform } from '@/components/stage/geometry'
import { getCameraAt, getPeekAt, seeCanvasFrom, useCanvas } from '@/components/stage/canvas'
import { getSight } from '@/components/stage/sight'
import { CrowdContext } from '@/components/stage/faces'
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
    const view = canvas.views.at(index)
    const shrink = width / SCREEN_WIDTH
    const screenHeight = height / shrink
    const { screen, camera, sight, seen, peek } = useMemo(() => {
        const screen = { width: SCREEN_WIDTH, height: screenHeight }
        const real = getCameraAt(canvas, index, screen, MARGINS)
        // A call deep in the run is drawn from an origin near it, like on the canvas itself.
        const origin = isNearOrigin(real, MAIN_ORIGIN) ? MAIN_ORIGIN : getOriginAt(real)
        const near = getPeekAt(canvas, index, screen, MARGINS)
        const peek = near && { callId: near.callId, refs: near.refs, isNew: false, place: seePlaceFrom(near.place, origin) }
        return { screen, camera: seeCameraFrom(real, origin), sight: getSight(canvas, [real], screen, index), seen: seeCanvasFrom(canvas, origin), peek }
    }, [canvas, index, screenHeight])
    if (!view) return null

    return (
        <div aria-hidden='true' className='relative overflow-hidden bg-slate-100' style={{ width, height }}>
            <div
                className='absolute left-0 top-0 origin-top-left bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]'
                style={{ ...screen, transform: `scale(${shrink})` }}
            >
                <div
                    className='absolute left-0 top-0 origin-top-left [font-variant-ligatures:none]'
                    style={{ transform: toCameraTransform(camera, screen), '--zoom': camera.zoom } as React.CSSProperties}
                >
                    <CrowdContext value={canvas.views.getCrowd()}>
                        <Scene
                            view={view}
                            before={null}
                            film={null}
                            code={canvas.code}
                            metrics={canvas.metrics}
                            views={canvas.views}
                            sight={sight}
                            places={seen.places}
                            sizes={canvas.sizes}
                            shelf={seen.shelf}
                            source={seen.source}
                            scrolls={seen.scrolls}
                            scrollWidth={canvas.scrollWidth}
                            peek={peek}
                            maxScopeIndex={canvas.maxScopeIndex}
                            isOverview={false}
                            isCopyInSight={false}
                        />
                    </CrowdContext>
                </div>
            </div>
        </div>
    )
}

export default Snapshot
