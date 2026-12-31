import React, { useCallback, useRef, useState } from 'react'
import { SeekHead } from '@/contexts/simulator/seekHead'
import { Hand, STEP_ROOM, getPressedStep, moveHand, takeKnob } from '@/components/simulator/player/scrub'

type Options = {
    // the strip of steps, and how wide it is
    containerElement: HTMLDivElement | null
    width: number
    // how many steps the run has
    total: number
    // the step the player is on
    index: number
    // the last step the viewer may go to, like the step a lesson holds the player at
    limit: number | null
    isMobile: boolean
    changeStep: (index: number) => void
    seekHead: SeekHead
}

// Left and right of the strip, the room the knob takes at its ends, in pixels.
const EDGE = 10
// A press this close to the knob takes it where it stands, in pixels. A finger is less exact.
const REACH = { mouse: 14, touch: 24 }
// How far a pressed hand goes before it drags, in pixels: a click is not perfectly still.
const SLOP = 3

// The viewer's hand on the slider, with a mouse or a finger alike. Moving a mouse over it shows
// a step. Pressing and dragging moves the knob through the run, as smoothly as the hand moves:
// between two steps, the canvas shows that moment of the change between them. A slow hand goes
// through one step at a time, a quick one crosses the run (scrub.ts). Letting go brings the knob
// to the nearest step, and the canvas plays the rest of the change to it. A press that does not
// drag is a jump: the player goes to the step under it, and no change plays on the way.
export const useStepScrub = ({ containerElement, width, total, index, limit, isMobile, changeStep, seekHead }: Options) => {
    const [isDragging, setIsDragging] = useState(false)
    const [hoveredStepIndex, setHoveredStepIndex] = useState<number | null>(null)
    const [isHovered, setIsHovered] = useState(false)
    const pointerRef = useRef<number | null>(null)
    // The hand while it holds the knob, and how far beside the knob's middle it took it.
    const handRef = useRef<Hand | null>(null)
    const gripRef = useRef(0)
    // Where the hand pressed, until it drags.
    const pressRef = useRef<number | null>(null)

    const last = Math.max(0, Math.min(total - 1, limit ?? Infinity))

    const strip = { room: total < 2 ? 0 : width / (total - 1), last }

    // Where a place on the screen is on the strip, in pixels from its first step.
    const getX = useCallback((clientX: number) => {
        if (!containerElement || !strip.room) return null
        return clientX - containerElement.getBoundingClientRect().left - EDGE
    }, [containerElement, strip.room])

    const seek = (hand: Hand) => {
        handRef.current = hand
        seekHead.set(hand.place)
        // The player is on the step the knob is nearest to: its sentence shows.
        changeStep(Math.round(hand.place))
        setHoveredStepIndex(Math.round(hand.place))
    }

    const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        const x = getX(e.clientX)
        if (x === null) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        pointerRef.current = e.pointerId
        setIsDragging(true)
        // Taken by its side, the knob stays where it is. A press elsewhere brings it to the step
        // nearest to the hand. Either way the hand drags it from there.
        const reach = e.pointerType === 'mouse' ? REACH.mouse : REACH.touch
        const step = getPressedStep(x, index, reach, strip)
        gripRef.current = x - step * strip.room
        pressRef.current = x
        handRef.current = takeKnob(step * strip.room, e.timeStamp, strip)
        changeStep(step)
        setHoveredStepIndex(step)
    }

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
        const x = getX(e.clientX)
        if (pointerRef.current === e.pointerId) {
            if (x === null || !handRef.current) return
            if (pressRef.current !== null && Math.abs(x - pressRef.current) < SLOP) return
            pressRef.current = null
            seek(moveHand(handRef.current, x - gripRef.current, e.timeStamp, strip))
            return
        }
        if (isMobile || e.pointerType !== 'mouse') return
        if (x !== null) setHoveredStepIndex(Math.round(takeKnob(x, 0, strip).place))
        setIsHovered(true)
    }

    // Let go: on to the nearest step, the one before or the one after.
    const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
        if (pointerRef.current !== e.pointerId) return
        pointerRef.current = null
        handRef.current = null
        pressRef.current = null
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
        // A slow hand leaves the knob behind: only the knob shows then, and not the mouse too.
        isMouseHidden: isDragging && strip.room < STEP_ROOM,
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
