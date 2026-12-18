import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as ESTree from 'estree'
import gsap from 'gsap'
import { cn } from '@/lib/utils'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isMotionReduced } from '@/components/stage/motion'
import { PartInfo, PartRef, readPart } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import Node from '@/components/code-view/Node'
import { CodeContext, Look, RING_ROOMS } from '@/components/code-view/context'
import { CodeState } from '@/components/code-view/state'
import { Range, RangedNode, keyOf } from '@/components/code-view/source'

type PartBox = Box & {
    key: string
    label: string
    // the cheat sheet entry that explains the part, which gives the box its color
    id: string | null
    // where the name tag goes, counted from the top of the box
    tagTop: number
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
    picked?: PartRef | null
    // name the picked part on its ring, for when nothing else on the page names it
    isPickedNamed?: boolean
    onPick?: (node: RangedNode, part: PartInfo) => void
    onHover?: (part: PartInfo | null) => void
    // parts to wash with their color, like every part of one kind
    marked?: PartRef[]
    className?: string
}

// Layout effects only run in a browser; tests draw the view on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// The height of the name tag on a ring, and how far it reaches down into the line of its part.
// The letters of a line start lower than that, and the rest of the tag lies in the gap above
// the part, so the tag covers no letter. A part with no box of its own starts at the top of
// its letters, not of its line.
const TAG_HEIGHT = 14
const TAG_DIP = 4
const TAG_DIP_INLINE = 1

const NO_PARTS: PartRef[] = []

// The part to frame for `element`. Parts with no box of their own, like a { } block, give way
// to the part around them.
const toFramed = (element: HTMLElement | null, frame: HTMLElement): HTMLElement | null => {
    let current = element
    while (current && frame.contains(current)) {
        const rect = current.getBoundingClientRect()
        if (current.dataset.range && rect.width > 0 && rect.height > 0) return current
        current = current.parentElement?.closest('[data-range]') as HTMLElement | null
    }
    return null
}

// Where the box of a part goes, inside the view. Its look says how much room the box keeps
// around the part, so the box never sits on the code beside it.
const measureBox = (element: HTMLElement | null, frame: HTMLElement): PartBox | null => {
    const part = element && readPart(element)
    if (!element || !part) return null
    const rect = element.getBoundingClientRect()
    const origin = frame.getBoundingClientRect()
    const [roomX, roomY] = RING_ROOMS[(element.dataset.look as Look | undefined) ?? 'none']
    return {
        key: `${part.type}-${keyOf(part.range)}`,
        left: rect.left - origin.left - roomX,
        top: rect.top - origin.top - roomY,
        width: rect.width + roomX * 2,
        height: rect.height + roomY * 2,
        label: part.label,
        id: part.id,
        tagTop: roomY + (getComputedStyle(element).display === 'inline' ? TAG_DIP_INLINE : TAG_DIP) - TAG_HEIGHT,
    }
}

const findElement = (frame: HTMLElement, part: PartRef) =>
    frame.querySelector<HTMLElement>(`[data-range="${keyOf(part.range)}"]${part.type ? `[data-node="${part.type}"]` : ''}`)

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

// The name of a part, on the top edge of its ring.
const Tag: React.FC<{ box: PartBox }> = ({ box }) => (
    <span
        className={cn('absolute left-0 whitespace-nowrap rounded-md px-1.5 font-sans text-[11px] font-medium text-white shadow-xs transition-colors duration-200', getTone(box.id).tag)}
        style={{ top: box.tagTop, height: TAG_HEIGHT, lineHeight: `${TAG_HEIGHT}px` }}
    >
        {box.label}
    </span>
)

// Shows any part of the code, from one number to the whole program, built from one component
// per type of node. Statements stand on their own rows; the pieces inside them sit in boxes, so
// the parts can be told apart. With the state of a step, parts that have a value by now show
// that value, like an equation being solved.
const CodeView: React.FC<CodeViewProps> = ({ code, node, state = null, isInteractive = !state, picked = null, isPickedNamed = false, onPick, onHover, marked = NO_PARTS, className }) => {
    const frameRef = useRef<HTMLDivElement>(null)
    const [hover, setHover] = useState<PartBox | null>(null)
    // the last part hovered, so its ring keeps its color and name while it fades
    const [lastHover, setLastHover] = useState<PartBox | null>(null)
    const [pickedBox, setPickedBox] = useState<PartBox | null>(null)
    const [lastPicked, setLastPicked] = useState<PartBox | null>(null)
    const [washes, setWashes] = useState<PartBox[]>([])
    // counts up when the view changes size, so the boxes are measured again
    const [resizes, setResizes] = useState(0)
    const range: Range = node.type === 'Program' ? [0, code.length] : (node as RangedNode).range
    const context = useMemo(() => ({ code, state, isInFocus: false }), [code, state])
    const pickedKey = picked ? `${picked.type ?? ''}-${keyOf(picked.range)}` : ''
    const markedKey = marked.map(part => `${part.type ?? ''}-${keyOf(part.range)}`).join(' ')

    useEffect(() => {
        const frame = frameRef.current
        if (!frame || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(() => setResizes(count => count + 1))
        observer.observe(frame)
        return () => observer.disconnect()
    }, [])

    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        const box = frame && picked ? measureBox(findElement(frame, picked), frame) : null
        setPickedBox(box)
        if (box) setLastPicked(box)
    }, [pickedKey, code, state, resizes])

    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        if (!frame || marked.length === 0) {
            setWashes(current => (current.length === 0 ? current : []))
            return
        }
        setWashes(marked.map(part => measureBox(findElement(frame, part), frame)).filter(box => box !== null))
    }, [markedKey, code, state, resizes])

    // The washes pop in one after the other, in the order the code is written.
    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        if (!frame || !markedKey || isMotionReduced()) return
        const spans = frame.querySelectorAll('[data-wash]')
        if (spans.length === 0) return
        const tween = gsap.fromTo(spans, { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: 'back.out(2)', stagger: { amount: Math.min(0.24, spans.length * 0.03) } })
        return () => {
            tween.kill()
        }
    }, [markedKey, code])

    const handleMouseOver = (event: React.MouseEvent) => {
        const frame = frameRef.current
        if (!isInteractive || !frame) return
        const framed = toFramed(findPart(event.target, frame), frame)
        // the space beside the code belongs to the whole program, which gets no ring
        const element = framed?.dataset.node === 'Program' ? null : framed
        const box = measureBox(element, frame)
        setHover(box)
        if (box) setLastHover(box)
        onHover?.(element ? readPart(element) : null)
    }

    const handleMouseLeave = () => {
        setHover(null)
        if (isInteractive) onHover?.(null)
    }

    const handleClick = (event: React.MouseEvent) => {
        if (!onPick) return
        const element = findPart(event.target, frameRef.current)
        const part = element && readPart(element)
        if (!part) return
        const found = findNode(node as RangedNode, part.type, part.range)
        if (found) onPick(found, part)
    }

    const ringed = hover ?? lastHover
    const kept = pickedBox ?? lastPicked

    return (
        <div
            ref={frameRef}
            className={cn('relative isolate whitespace-pre font-code text-[14px] leading-6 text-slate-800', onPick && 'cursor-pointer', className)}
            onMouseOver={handleMouseOver}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
        >
            <CodeContext.Provider value={context}>
                <Node node={{ ...(node as RangedNode), range }} />
            </CodeContext.Provider>
            {washes.map(box => (
                <span
                    key={box.key}
                    data-wash=''
                    aria-hidden='true'
                    className={cn('pointer-events-none absolute -z-10 rounded-lg', getTone(box.id).wash)}
                    style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
                />
            ))}
            <GlideBox box={pickedBox} className={cn('rounded-lg ring-2 ring-inset transition-colors duration-200', kept && getTone(kept.id).picked)}>
                {isPickedNamed && kept && !hover && <Tag box={kept} />}
            </GlideBox>
            <GlideBox box={hover} className={cn('z-10 rounded-lg ring-2 ring-inset transition-shadow duration-200', ringed && getTone(ringed.id).ring)}>
                {ringed && <Tag box={ringed} />}
            </GlideBox>
        </div>
    )
}

export default CodeView
