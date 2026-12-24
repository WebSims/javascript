import React, { useCallback, useRef, useState } from 'react'
import { SeekHead } from '@/contexts/simulator/seekHead'

type Options = {
    // the strip of steps, and how wide it is
    containerElement: HTMLDivElement | null
    width: number
    // how many steps the run has
    total: number
    // the last step the viewer may go to, like the step a lesson holds the player at
    limit: number | null
    isMobile: boolean
    changeStep: (index: number) => void
    seekHead: SeekHead
}

// Left and right of the strip, the room the knob takes at its ends, in pixels.
const EDGE = 10

// The viewer's hand on the slider, with a mouse or a finger alike. Moving a mouse over it shows
// a step. Pressing and dragging moves the knob through the run, as smoothly as the hand moves:
// between two steps, the canvas shows that moment of the change between them. Letting go
// brings the knob to the nearest step, and the canvas plays the rest of the change to it.
export const useStepScrub = ({ containerElement, width, total, limit, isMobile, changeStep, seekHead }: Options) => {
    const [isDragging, setIsDragging] = useState(false)
    const [hoveredStepIndex, setHoveredStepIndex] = useState<number | null>(null)
    const [isHovered, setIsHovered] = useState(false)
    const pointerRef = useRef<number | null>(null)

    const last = Math.max(0, Math.min(total - 1, limit ?? Infinity))

    // The place in the run under a place on the screen: 12.4 is between steps 12 and 13.
    const getPlaceAt = useCallback((clientX: number) => {
        if (!containerElement || !width || total < 2) return null
        const rect = containerElement.getBoundingClientRect()
        const place = (clientX - rect.left - EDGE) / (width / (total - 1))
        return Math.max(0, Math.min(place, last))
    }, [containerElement, width, total, last])

    const seek = (clientX: number) => {
        const place = getPlaceAt(clientX)
        if (place === null) return
        seekHead.set(place)
        // The player is on the step the knob is nearest to: its sentence shows.
        changeStep(Math.round(place))
        setHoveredStepIndex(Math.round(place))
    }

    const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        if (total < 2) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        pointerRef.current = e.pointerId
        setIsDragging(true)
        seek(e.clientX)
    }

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
        if (pointerRef.current === e.pointerId) {
            seek(e.clientX)
            return
        }
        if (isMobile || e.pointerType !== 'mouse') return
        const place = getPlaceAt(e.clientX)
        if (place !== null) setHoveredStepIndex(Math.round(place))
        setIsHovered(true)
    }

    // Let go: on to the nearest step, the one before or the one after.
    const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
        if (pointerRef.current !== e.pointerId) return
        pointerRef.current = null
        const place = seekHead.get()
        setIsDragging(false)
        if (e.pointerType !== 'mouse') setIsHovered(false)
        if (place === null) return
        changeStep(Math.round(place))
        seekHead.set(null)
    }

    const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
        if (!isMobile && e.pointerType === 'mouse') setIsHovered(true)
    }

    const handlePointerLeave = () => {
        if (pointerRef.current !== null) return
        setIsHovered(false)
        setHoveredStepIndex(null)
    }

    return {
        isDragging,
        isTooltipOpen: isDragging || isHovered,
        hoveredStepIndex,
        pointerHandlers: {
            onPointerEnter: handlePointerEnter,
            onPointerLeave: handlePointerLeave,
            onPointerMove: handlePointerMove,
            onPointerDown: handlePointerDown,
            onPointerUp: handlePointerUp,
            onPointerCancel: handlePointerUp,
            onLostPointerCapture: handlePointerUp,
        },
    }
}
