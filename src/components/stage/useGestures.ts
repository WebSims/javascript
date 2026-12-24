import React, { RefObject, useEffect, useRef, useState } from 'react'
import { Camera, Point, clamp, zoomCamera } from '@/components/stage/geometry'

// How much one notch of the mouse wheel zooms. A pinch on a trackpad sends smaller numbers.
const WHEEL_ZOOM = 0.0016
const PINCH_ZOOM = 0.01

// A canvas let go of while it moves glides on and slows down, like a sheet pushed on a table.
// How fast it slows: its speed falls to a third in this many milliseconds.
const GLIDE_TIME = 325
// Slower than this, in pixels per millisecond, it stops at once.
const GLIDE_FROM = 0.12
// Only the moves of this last stretch of a drag, in milliseconds, say how fast it went.
const GLIDE_SAMPLE = 90

// Two fingers that slide on a trackpad move the canvas; a pinch, or the wheel of a mouse, zooms.
// A mouse wheel turns in notches of 120; a trackpad sends any number, often sideways too. Once a
// trackpad is seen, the scroll that follows close after it is a trackpad's as well.
const TRACKPAD_GAP = 400
type LegacyWheel = WheelEvent & { wheelDeltaY?: number }
const isNotchOfWheel = (event: LegacyWheel) =>
    event.deltaMode !== 0 || (event.wheelDeltaY !== undefined && event.wheelDeltaY !== 0 && event.wheelDeltaY % 120 === 0)

const getMiddle = (points: Point[]): Point => ({
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
})

const getSpread = (points: Point[]) => points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0

type Options = {
    stageNode: HTMLDivElement | null
    cameraRef: RefObject<Camera>
    // how far the camera may zoom out and in
    limits: { min: number, max: number }
    showCamera: (camera: Camera) => void
    stopCamera: () => void
    // draws what the camera sees from these places
    look: (cameras: Camera[]) => void
    // a press that did not move: what it was on
    onTap?: (target: HTMLElement) => void
}

// A press that moves less than this many pixels is a tap, not a drag.
const TAP_SLACK = 6

// The viewer's hand on the canvas. The viewer only looks: the canvas moves and zooms as a
// whole, and nothing on it can be picked up or moved. One finger or the mouse drags it, and it
// glides on when let go; two fingers or the wheel zoom it, two fingers on a trackpad slide it,
// and a press that does not move is a tap. `isHeld`: a finger or the mouse button is down on it.
export const useGestures = ({ stageNode, cameraRef, limits, showCamera, stopCamera, look, onTap }: Options) => {
    const pointersRef = useRef(new Map<number, Point>())
    const gestureRef = useRef<{ camera: Camera, middle: Point, spread: number } | null>(null)
    const [isHeld, setIsHeld] = useState(false)
    // the last moves of a drag, to know how fast it went: where the hand was, and when
    const movesRef = useRef<{ x: number, y: number, at: number }[]>([])
    const glideRef = useRef<{ frame: number, camera: Camera } | null>(null)
    const trackpadRef = useRef(-Infinity)

    const stopGlide = () => {
        if (glideRef.current) cancelAnimationFrame(glideRef.current.frame)
        glideRef.current = null
    }
    const stopGlideRef = useRef(stopGlide)

    // The canvas glides on at the speed the hand let go of it, slower and slower. Anything else
    // that moves the camera, like the next step, stops the glide.
    const glide = (speed: Point) => {
        stopGlide()
        let velocity = speed
        let last = performance.now()
        const move = (now: number) => {
            const glider = glideRef.current
            if (!glider || cameraRef.current !== glider.camera) return stopGlide()
            const passed = Math.min(64, now - last)
            last = now
            const camera = cameraRef.current
            showCamera({ ...camera, x: camera.x - (velocity.x * passed) / camera.zoom, y: camera.y - (velocity.y * passed) / camera.zoom })
            look([cameraRef.current])
            const fade = Math.exp(-passed / GLIDE_TIME)
            velocity = { x: velocity.x * fade, y: velocity.y * fade }
            if (Math.hypot(velocity.x, velocity.y) < 0.02) return stopGlide()
            glider.camera = cameraRef.current
            glider.frame = requestAnimationFrame(move)
        }
        glideRef.current = { frame: requestAnimationFrame(move), camera: cameraRef.current }
    }

    useEffect(() => () => stopGlideRef.current(), [])

    // The wheel zooms around the pointer. React listens passively, so this is a listener of its own.
    useEffect(() => {
        if (!stageNode) return
        const handleWheel = (event: LegacyWheel) => {
            event.preventDefault()
            stopCamera()
            stopGlideRef.current()
            const now = performance.now()
            const isSlide = !event.ctrlKey && (event.shiftKey || event.deltaX !== 0 || !isNotchOfWheel(event) || now - trackpadRef.current < TRACKPAD_GAP)
            if (isSlide) {
                if (!event.shiftKey) trackpadRef.current = now
                const camera = cameraRef.current
                // shift and a mouse wheel slide the canvas sideways
                const [x, y] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY]
                showCamera({ ...camera, x: camera.x + x / camera.zoom, y: camera.y + y / camera.zoom })
                look([cameraRef.current])
                return
            }
            const box = stageNode.getBoundingClientRect()
            const point = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
            const camera = cameraRef.current
            const zoom = clamp(camera.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), limits.min, limits.max)
            showCamera(zoomCamera(camera, point, zoom))
            look([cameraRef.current])
        }
        stageNode.addEventListener('wheel', handleWheel, { passive: false })
        return () => stageNode.removeEventListener('wheel', handleWheel)
    }, [stageNode, cameraRef, limits, showCamera, stopCamera, look])

    // where the press that may become a tap started, and on what
    const tapRef = useRef<{ x: number, y: number, target: HTMLElement } | null>(null)

    const startGesture = () => {
        const points = [...pointersRef.current.values()]
        gestureRef.current = points.length > 0 ? { camera: cameraRef.current, middle: getMiddle(points), spread: getSpread(points) } : null
    }

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button, [data-no-drag]')) return
        event.currentTarget.setPointerCapture(event.pointerId)
        stopGlide()
        movesRef.current = [{ x: event.clientX, y: event.clientY, at: event.timeStamp }]
        tapRef.current = pointersRef.current.size === 0 ? { x: event.clientX, y: event.clientY, target: event.target as HTMLElement } : null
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
        movesRef.current = [...movesRef.current.filter(item => event.timeStamp - item.at < GLIDE_SAMPLE), { ...middle, at: event.timeStamp }]
        const moved = {
            ...gesture.camera,
            x: gesture.camera.x - (middle.x - gesture.middle.x) / gesture.camera.zoom,
            y: gesture.camera.y - (middle.y - gesture.middle.y) / gesture.camera.zoom,
        }
        if (gesture.spread === 0) {
            showCamera(moved)
        } else {
            const box = event.currentTarget.getBoundingClientRect()
            const point = { x: middle.x - box.left - box.width / 2, y: middle.y - box.top - box.height / 2 }
            showCamera(zoomCamera(moved, point, clamp(gesture.camera.zoom * (getSpread(points) / gesture.spread), limits.min, limits.max)))
        }
        look([cameraRef.current])
    }

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        // One finger or the mouse, down and up on the same spot: a tap on what was under it.
        const tap = tapRef.current
        tapRef.current = null
        if (tap && event.type === 'pointerup' && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= TAP_SLACK) onTap?.(tap.target)
        const wasDrag = pointersRef.current.size === 1 && gestureRef.current?.spread === 0
        pointersRef.current.delete(event.pointerId)
        startGesture()
        if (pointersRef.current.size > 0) return
        setIsHeld(false)
        // Let go while it still moved: the canvas glides on.
        const moves = movesRef.current.filter(item => event.timeStamp - item.at < GLIDE_SAMPLE)
        movesRef.current = []
        if (!wasDrag || event.type !== 'pointerup' || moves.length < 2) return
        const [first, last] = [moves[0], moves[moves.length - 1]]
        const time = Math.max(1, last.at - first.at)
        const speed = { x: (last.x - first.x) / time, y: (last.y - first.y) / time }
        if (Math.hypot(speed.x, speed.y) >= GLIDE_FROM) glide(speed)
    }

    return { isHeld, handlePointerDown, handlePointerMove, handlePointerUp }
}
