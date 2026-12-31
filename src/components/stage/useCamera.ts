import { Dispatch, RefObject, SetStateAction, useCallback, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Camera, Origin, Size, clamp, getOriginAt, isNearOrigin, moveCamera, seeCameraFrom, toCameraTransform } from '@/components/stage/geometry'
import { getFlightPath } from '@/components/stage/sight'
import { getNow, isMotionReduced } from '@/components/stage/motion'

// The camera on its way: where it left, where it goes, and when, on the clock of the films.
type Flight = { from: Camera, to: Camera, start: number, duration: number, frame: number }

export const ease = (amount: number) => amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2

type Options<Shown> = {
    // The newest size of the stage, and the origin the scene is drawn from. The camera sets the
    // origin too, when it gets too far from it.
    liveRef: RefObject<{ stageSize: Size, origin: Origin }>
    setShown: Dispatch<SetStateAction<Shown>>
    // draws what the camera sees from these places
    look: (cameras: Camera[]) => void
}

// The camera of the run view. It moves the world, the element everything on the canvas is drawn
// in, without a render: `showCamera` puts it somewhere at once, `flyTo` brings it there over time.
export const useCamera = <Shown extends { origin: Origin }>({ liveRef, setShown, look }: Options<Shown>) => {
    const worldRef = useRef<HTMLDivElement>(null)
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 })
    const flightRef = useRef<Flight | null>(null)

    // Puts the camera somewhere. When that is too far from the origin, the scene is first drawn
    // again from an origin where the camera is. `isInEffect`: React is laying the page out, and
    // draws the scene again by itself before the page is painted.
    const showCamera = useCallback((camera: Camera, isInEffect = false) => {
        cameraRef.current = camera
        if (!isNearOrigin(camera, liveRef.current.origin)) {
            const origin = getOriginAt(camera)
            liveRef.current = { ...liveRef.current, origin }
            if (isInEffect) setShown(now => ({ ...now, origin }))
            else flushSync(() => setShown(now => ({ ...now, origin })))
        }
        const world = worldRef.current
        if (!world) return
        const view = seeCameraFrom(camera, liveRef.current.origin)
        world.style.transform = toCameraTransform(view, liveRef.current.stageSize)
        // Cards read this to know how small they are on the screen.
        world.style.setProperty('--zoom', String(view.zoom))
    }, [liveRef, setShown])

    // Stops the camera where it is right now, in the middle of a flight.
    const stopCamera = useCallback(() => {
        if (flightRef.current) cancelAnimationFrame(flightRef.current.frame)
        flightRef.current = null
    }, [])

    // Flies the camera there, a little further on every frame. `delay` holds it where it is for
    // a while first.
    const flyTo = useCallback((to: Camera, duration: number, delay = 0) => {
        stopCamera()
        const from = cameraRef.current
        const isThere = Math.abs(from.x - to.x) < 0.01 && Math.abs(from.y - to.y) < 0.01 && Math.abs(from.zoom / to.zoom - 1) < 0.0001
        look(getFlightPath(from, to))
        if (duration <= 0 || isThere || isMotionReduced()) return showCamera(to)
        const flight: Flight = { from, to, start: getNow() + delay, duration, frame: 0 }
        const fly = () => {
            const amount = clamp((getNow() - flight.start) / flight.duration, 0, 1)
            showCamera(moveCamera(from, to, ease(amount)))
            if (amount >= 1) flightRef.current = null
            else flight.frame = requestAnimationFrame(fly)
        }
        flightRef.current = flight
        flight.frame = requestAnimationFrame(fly)
    }, [showCamera, stopCamera, look])

    return { worldRef, cameraRef, showCamera, stopCamera, flyTo }
}
