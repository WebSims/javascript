import React, { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { isMotionReduced } from '@/components/stage/motion'

type Options = {
    // the lines as they stand now: each number names a line
    order: number[]
    // true when the lines may not move any more
    isLocked: boolean
    // the learner started to drag a line
    onStart: () => void
    // the dragged line crossed another one: it goes from one place to another
    onMove: (from: number, to: number) => void
}

type Drag = {
    line: number
    pointerId: number
    // where the pointer went down, and where it is now
    startY: number
    y: number
    // how far below the top of its row the pointer went down
    grab: number
    // false until the pointer has moved far enough: a press without a move is a tap
    isOn: boolean
}

// a pointer has to move this far before a press turns into a drag
const START_DISTANCE = 5

// The place a dragged row belongs at: after every other row whose middle is above its own
// middle. `middles` are the middles of the other rows, from the top down.
export const getDropPlace = (middles: number[], middle: number) => middles.filter(other => other < middle).length

// Rows of a list that the learner can drag up and down. The list re-orders while the row is
// in the air, so the learner always sees the order a drop would give. With a mouse the whole
// row drags. With a finger only the grip does (`data-grip`): the rest of the row scrolls.
export const useLineDrag = ({ order, isLocked, onStart, onMove }: Options) => {
    const listRef = useRef<HTMLOListElement>(null)
    const rowRefs = useRef(new Map<number, HTMLButtonElement>())
    const topsRef = useRef(new Map<number, number>())
    const dragRef = useRef<Drag | null>(null)
    const wasDraggedRef = useRef(false)
    // the line in the air, or null
    const [dragged, setDragged] = useState<number | null>(null)

    // Puts the dragged row under the pointer, inside the list. Gives the middle the row would have
    // without the edges of the list: so a tall row can still pass a short one at the edge.
    const follow = (drag: Drag) => {
        const list = listRef.current
        const row = rowRefs.current.get(drag.line)
        if (!list || !row) return null
        const wanted = drag.y - drag.grab - list.getBoundingClientRect().top - list.clientTop
        const top = Math.max(0, Math.min(wanted, list.clientHeight - row.offsetHeight))
        gsap.set(row, { y: top - row.offsetTop })
        return wanted + row.offsetHeight / 2
    }

    // A row that got a new place glides there. The row in the air stays under the pointer.
    useLayoutEffect(() => {
        const before = topsRef.current
        const now = new Map<number, number>()
        const drag = dragRef.current
        rowRefs.current.forEach((row, line) => {
            now.set(line, row.offsetTop)
            if (drag?.isOn && drag.line === line) {
                follow(drag)
                return
            }
            const from = before.get(line)
            if (from === undefined || from === row.offsetTop || isMotionReduced()) return
            gsap.fromTo(row, { y: from - row.offsetTop }, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: true })
        })
        topsRef.current = now
    }, [order])

    const handlePointerDown = (event: React.PointerEvent, line: number) => {
        wasDraggedRef.current = false
        if (isLocked || event.button !== 0) return
        const isOnGrip = !!(event.target as Element).closest('[data-grip]')
        if (event.pointerType !== 'mouse' && !isOnGrip) return
        const row = rowRefs.current.get(line)
        if (!row) return
        dragRef.current = {
            line,
            pointerId: event.pointerId,
            startY: event.clientY,
            y: event.clientY,
            grab: event.clientY - row.getBoundingClientRect().top,
            isOn: false,
        }
    }

    const handlePointerMove = (event: React.PointerEvent) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        drag.y = event.clientY
        if (!drag.isOn) {
            if (Math.abs(drag.y - drag.startY) < START_DISTANCE) return
            drag.isOn = true
            rowRefs.current.get(drag.line)?.setPointerCapture(drag.pointerId)
            setDragged(drag.line)
            onStart()
        }
        const middle = follow(drag)
        if (middle === null) return
        const middles = order
            .filter(line => line !== drag.line)
            .map(line => rowRefs.current.get(line))
            .map(row => (row ? row.offsetTop + row.offsetHeight / 2 : 0))
        const from = order.indexOf(drag.line)
        const to = getDropPlace(middles, middle)
        if (to !== from) onMove(from, to)
    }

    // The row lands in the place the list shows.
    const handlePointerEnd = (event: React.PointerEvent) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        if (!drag.isOn) return
        wasDraggedRef.current = true
        setDragged(null)
        const row = rowRefs.current.get(drag.line)
        if (!row) return
        if (isMotionReduced()) gsap.set(row, { y: 0 })
        else gsap.to(row, { y: 0, duration: 0.18, ease: 'power2.out', overwrite: true })
    }

    return {
        listRef,
        dragged,
        setRow: (line: number, row: HTMLButtonElement | null) => {
            if (row) rowRefs.current.set(line, row)
            else rowRefs.current.delete(line)
        },
        getRowProps: (line: number) => ({
            onPointerDown: (event: React.PointerEvent) => handlePointerDown(event, line),
            onPointerMove: handlePointerMove,
            onPointerUp: handlePointerEnd,
            onPointerCancel: handlePointerEnd,
        }),
        // True for the click that ends a drag: that click is not a tap.
        isDragClick: () => {
            const wasDragged = wasDraggedRef.current
            wasDraggedRef.current = false
            return wasDragged
        },
    }
}
