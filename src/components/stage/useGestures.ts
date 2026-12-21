import React, { RefObject, useEffect, useRef, useState } from 'react'
import { Camera, Point, clamp, zoomCamera } from '@/components/stage/geometry'

// How much one notch of the mouse wheel zooms. A pinch on a trackpad sends smaller numbers.
const WHEEL_ZOOM = 0.0016
const PINCH_ZOOM = 0.01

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

// The viewer's hand on the canvas: one finger or the mouse drags it, two fingers or the wheel
// zoom it, and a press that does not move is a tap. `isHeld`: a finger or the mouse button is down on it.
export const useGestures = ({ stageNode, cameraRef, limits, showCamera, stopCamera, look, onTap }: Options) => {
    const pointersRef = useRef(new Map<number, Point>())
    const gestureRef = useRef<{ camera: Camera, middle: Point, spread: number } | null>(null)
    const [isHeld, setIsHeld] = useState(false)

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
        pointersRef.current.delete(event.pointerId)
        startGesture()
        if (pointersRef.current.size === 0) setIsHeld(false)
    }

    return { isHeld, handlePointerDown, handlePointerMove, handlePointerUp }
}
