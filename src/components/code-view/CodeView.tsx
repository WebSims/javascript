import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as ESTree from 'estree'
import { cn } from '@/lib/utils'
import Node from '@/components/code-view/Node'
import { CodeContext } from '@/components/code-view/context'
import { CodeState } from '@/components/code-view/state'
import { Range, RangedNode, keyOf } from '@/components/code-view/source'

type Box = {
    left: number
    top: number
    width: number
    height: number
    label: string
}

type CodeViewProps = {
    code: string
    // the part to show; the whole program when left out
    node: RangedNode | ESTree.Program
    // the state of one step, or nothing to show the code as written
    state?: CodeState | null
    // hovering a part draws a ring around it and names it
    isInteractive?: boolean
    // a part to keep ringed, like the one picked with a click
    picked?: Range | null
    onPick?: (node: RangedNode) => void
    className?: string
}

// Layout effects only run in a browser; tests draw the view on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// The ring around a hovered or picked part keeps this much room from its code.
const RING_ROOM = 6

// Where a part's ring goes, inside the view. Parts with no box of their own, like a { } block,
// give way to the part around them. Parts with less room inside than RING_ROOM get a ring
// outside their edges, so it never sits on the code.
const measureBox = (element: HTMLElement | null, frame: HTMLElement): Box | null => {
    let current = element
    while (current && frame.contains(current)) {
        const rect = current.getBoundingClientRect()
        if (current.dataset.range && rect.width > 0 && rect.height > 0) {
            const origin = frame.getBoundingClientRect()
            const outset = Math.max(0, RING_ROOM - parseFloat(getComputedStyle(current).paddingTop || '0'))
            return {
                left: rect.left - origin.left - outset,
                top: rect.top - origin.top - outset,
                width: rect.width + outset * 2,
                height: rect.height + outset * 2,
                label: current.dataset.label ?? '',
            }
        }
        current = current.parentElement?.closest('[data-range]') as HTMLElement | null
    }
    return null
}

const findPart = (target: EventTarget | null, frame: HTMLElement | null) => {
    const element = (target as HTMLElement | null)?.closest?.('[data-range]') as HTMLElement | null
    return element && frame?.contains(element) ? element : null
}

const findNode = (root: RangedNode, type: string | undefined, range: number[]): RangedNode | null => {
    if (root.type === type && root.range?.[0] === range[0] && root.range?.[1] === range[1]) return root
    for (const [key, value] of Object.entries(root)) {
        if (key === 'parent' || key === 'loc' || key === 'range' || key === 'tokens' || key === 'comments') continue
        const items = Array.isArray(value) ? value : [value]
        for (const item of items) {
            if (!item || typeof item !== 'object' || typeof item.type !== 'string' || !Array.isArray(item.range)) continue
            if (item.range[0] > range[0] || item.range[1] < range[1]) continue
            const found = findNode(item, type, range)
            if (found) return found
        }
    }
    return null
}

// Shows any part of the code, from one number to the whole program, built from one component
// per type of node. Statements stand on their own rows; the pieces inside them sit in boxes, so
// the parts can be told apart. With the state of a step, parts that have a value by now show
// that value, like an equation being solved.
const CodeView: React.FC<CodeViewProps> = ({ code, node, state = null, isInteractive = !state, picked = null, onPick, className }) => {
    const frameRef = useRef<HTMLDivElement>(null)
    const [hover, setHover] = useState<Box | null>(null)
    const [pickedBox, setPickedBox] = useState<Box | null>(null)
    const range: Range = node.type === 'Program' ? [0, code.length] : (node as RangedNode).range
    const context = useMemo(() => ({ code, state, isInFocus: false }), [code, state])

    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        if (!frame || !picked) {
            setPickedBox(null)
            return
        }
        setPickedBox(measureBox(frame.querySelector<HTMLElement>(`[data-range="${keyOf(picked)}"]`), frame))
    }, [picked, code, state])

    const handleMouseOver = (event: React.MouseEvent) => {
        if (!isInteractive || !frameRef.current) return
        setHover(measureBox(findPart(event.target, frameRef.current), frameRef.current))
    }

    const handleClick = (event: React.MouseEvent) => {
        if (!onPick) return
        const element = findPart(event.target, frameRef.current)
        if (!element) return
        const [start, end] = (element.dataset.range ?? '').split(':').map(Number)
        const found = findNode(node as RangedNode, element.dataset.node, [start, end])
        if (found) onPick(found)
    }

    return (
        <div
            ref={frameRef}
            className={cn('relative whitespace-pre font-code text-[14px] leading-6 text-slate-800', onPick && 'cursor-pointer', className)}
            onMouseOver={handleMouseOver}
            onMouseLeave={() => setHover(null)}
            onClick={handleClick}
        >
            <CodeContext.Provider value={context}>
                <Node node={{ ...(node as RangedNode), range }} />
            </CodeContext.Provider>
            {pickedBox && (
                <span aria-hidden='true' className='pointer-events-none absolute rounded-lg bg-amber-300/15 ring-2 ring-amber-400' style={pickedBox} />
            )}
            {hover && (
                <>
                    <span aria-hidden='true' className='pointer-events-none absolute rounded-lg ring-2 ring-sky-500' style={hover} />
                    <span
                        aria-hidden='true'
                        className='pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-md bg-sky-600 px-1.5 py-px font-sans text-[11px] font-medium leading-4 text-white shadow-xs'
                        style={{ left: hover.left, top: hover.top - 3 }}
                    >
                        {hover.label}
                    </span>
                </>
            )}
        </div>
    )
}

export default CodeView
