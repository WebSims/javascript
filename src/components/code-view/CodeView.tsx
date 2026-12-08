import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as ESTree from 'estree'
import { cn } from '@/lib/utils'
import Node from '@/components/code-view/Node'
import { CodeContext } from '@/components/code-view/context'
import { CodeState } from '@/components/code-view/state'
import { Range, RangedNode, getLeftColumn, getScreenColumn, indentOf, keyOf } from '@/components/code-view/source'

type Box = {
    left: number
    top: number
    width: number
    height: number
    // where the part starts on its first line, when it starts after the left edge of the box
    notch: { x: number, y: number } | null
    label: string
}

type CodeViewProps = {
    code: string
    // the part to show; the whole program when left out
    node: RangedNode | ESTree.Program
    // the state of one step, or nothing to show the code as written
    state?: CodeState | null
    // hovering a part draws a box around it and names it
    isInteractive?: boolean
    // a part to keep framed, like the one picked with a click
    picked?: Range | null
    onPick?: (node: RangedNode) => void
    className?: string
}

// Layout effects only run in a browser; tests draw the view on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const getCharWidth = (element: HTMLElement) => {
    const probe = document.createElement('span')
    probe.textContent = '0'.repeat(20)
    element.appendChild(probe)
    const width = probe.getBoundingClientRect().width / 20
    probe.remove()
    return width
}

// The shape around a part. A part on one line gets a rectangle. A part on many lines gets one
// shape from its least indented line to its longest one, with a notch on the first line when
// it starts after other code, like the { of a function body.
const measureBox = (element: HTMLElement, frame: HTMLElement, code: string, rootStart: number, column: number): Box | null => {
    const rects = [...element.getClientRects()].filter(rect => rect.width > 0 || rect.height > 0)
    if (rects.length === 0) return null
    const origin = frame.getBoundingClientRect()
    const first = rects[0]
    let left = first.left
    if (rects.length > 1) {
        const [start, end] = (element.dataset.range ?? '0:0').split(':').map(Number) as Range
        const startColumn = getScreenColumn(code, start, rootStart, column)
        left -= (startColumn - getLeftColumn(code, [start, end], rootStart, column)) * getCharWidth(frame)
    }
    const right = Math.max(...rects.map(rect => rect.right))
    const top = Math.min(...rects.map(rect => rect.top))
    const bottom = Math.max(...rects.map(rect => rect.bottom))
    const notchX = first.left - left
    return {
        left: left - origin.left - 3,
        top: top - origin.top - 1,
        width: right - left + 6,
        height: bottom - top + 2,
        notch: notchX > 1 ? { x: notchX, y: first.bottom - top + 1 } : null,
        label: element.dataset.label ?? '',
    }
}

const toShapeStyle = ({ left, top, width, height, notch }: Box): React.CSSProperties => ({
    left,
    top,
    width,
    height,
    ...(notch ? { clipPath: `polygon(${notch.x}px 0, 100% 0, 100% 100%, 0 100%, 0 ${notch.y}px, ${notch.x}px ${notch.y}px)` } : {}),
})

const findPart = (target: EventTarget | null, frame: HTMLElement | null) => {
    const element = (target as HTMLElement | null)?.closest?.('[data-range]') as HTMLElement | null
    return element && frame?.contains(element) ? element : null
}

// Shows any part of the code, from one number to the whole program, built from one component
// per type of node. Without a state it reads exactly like the source. With the state of a
// step, parts that have a value by now show that value, like an equation being solved.
const CodeView: React.FC<CodeViewProps> = ({ code, node, state = null, isInteractive = !state, picked = null, onPick, className }) => {
    const frameRef = useRef<HTMLPreElement>(null)
    const [hover, setHover] = useState<Box | null>(null)
    const [pickedBox, setPickedBox] = useState<Box | null>(null)
    const range: Range = node.type === 'Program' ? [0, code.length] : (node as RangedNode).range
    // Lines after the first move left by the indent of the first line, so a part cut out of the
    // middle of the code keeps its own indents.
    const rootStart = range[0]
    const column = indentOf(code, rootStart)
    const context = useMemo(() => ({ code, state, column, isInFocus: false }), [code, state, column])

    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        if (!frame || !picked) {
            setPickedBox(null)
            return
        }
        const element = frame.querySelector<HTMLElement>(`[data-range="${keyOf(picked)}"]`)
        setPickedBox(element ? measureBox(element, frame, code, rootStart, column) : null)
    }, [picked, code, rootStart, column, state])

    const handleMouseOver = (event: React.MouseEvent) => {
        if (!isInteractive || !frameRef.current) return
        const element = findPart(event.target, frameRef.current)
        setHover(element ? measureBox(element, frameRef.current, code, rootStart, column) : null)
    }

    const handleClick = (event: React.MouseEvent) => {
        if (!onPick) return
        const element = findPart(event.target, frameRef.current)
        if (!element) return
        const [start, end] = (element.dataset.range ?? '').split(':').map(Number)
        const type = element.dataset.node
        const found = findNode(node as RangedNode, type, [start, end])
        if (found) onPick(found)
    }

    return (
        <pre
            ref={frameRef}
            className={cn('relative isolate whitespace-pre font-code text-[14px] leading-7 text-slate-800', onPick && 'cursor-pointer', className)}
            onMouseOver={handleMouseOver}
            onMouseLeave={() => setHover(null)}
            onClick={handleClick}
        >
            {pickedBox && (
                <span aria-hidden='true' className='pointer-events-none absolute -z-10 rounded-md bg-amber-100' style={toShapeStyle(pickedBox)} />
            )}
            {hover && (
                <>
                    <span aria-hidden='true' className='pointer-events-none absolute -z-10 rounded-md bg-sky-100' style={toShapeStyle(hover)} />
                    <span
                        aria-hidden='true'
                        className='pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-md bg-sky-600 px-1.5 py-px font-sans text-[11px] font-medium leading-4 text-white shadow-sm'
                        style={{ left: hover.left + (hover.notch?.x ?? 0), top: hover.top - 2 }}
                    >
                        {hover.label}
                    </span>
                </>
            )}
            <CodeContext.Provider value={context}>
                <Node node={{ ...(node as RangedNode), range }} />
            </CodeContext.Provider>
        </pre>
    )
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

export default CodeView
