import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as ESTree from 'estree'
import gsap from 'gsap'
import { useLevel } from '@/hooks/useLevel'
import { cn } from '@/lib/utils'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isMotionReduced } from '@/components/stage/motion'
import { PartInfo, PartRef, readPart } from '@/components/code-view/marks'
import { readPointing } from '@/components/code-view/pointing'
import { getTone } from '@/components/code-view/tones'
import Node from '@/components/code-view/Node'
import { CodeContext, Look, RING_ROOMS } from '@/components/code-view/context'
import { CodeState } from '@/components/code-view/state'
import { Range, RangedNode, isSameRange, keyOf } from '@/components/code-view/source'

type PartBox = Box & {
    key: string
    label: string
    // the cheat sheet entry that explains the part, which gives the box its color
    id: string | null
    element: HTMLElement
}

type CodeViewProps = {
    code: string
    // the part to show; the whole program when left out
    node: RangedNode | ESTree.Program
    // the state of one step, or nothing to show the code as written
    state?: CodeState | null
    // hovering a part draws a ring around it, names it and blurs the code around its own signs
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

// The place of a part on screen. A part that is drawn inline, like `b = [1, 2]` inside `let`, has
// a box as tall as its letters only, so the parts inside it count too.
const measurePart = (element: HTMLElement) => {
    const rects = [element, ...(element.dataset.look === 'none' ? element.querySelectorAll('[data-range]') : [])]
        .map(part => part.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0)
    if (rects.length === 0) return element.getBoundingClientRect()
    const left = Math.min(...rects.map(rect => rect.left))
    const top = Math.min(...rects.map(rect => rect.top))
    return {
        left,
        top,
        width: Math.max(...rects.map(rect => rect.right)) - left,
        height: Math.max(...rects.map(rect => rect.bottom)) - top,
    }
}

// Where the box of a part goes, inside the view. Its look says how much room the box keeps
// around the part, so the box never sits on the code beside it.
const measureBox = (element: HTMLElement | null, frame: HTMLElement): PartBox | null => {
    const part = element && readPart(element)
    if (!element || !part) return null
    const rect = measurePart(element)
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
        element,
    }
}

// Where the highlight of an operand goes: right on its edge, inside the ring of the part around it.
const measureOperand = (element: HTMLElement, frame: HTMLElement): Box => {
    const rect = measurePart(element)
    const origin = frame.getBoundingClientRect()
    return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }
}

// How far the badge below a part must move up to stay in view, when the part goes on below the
// edge of the area that scrolls. It never moves above the part.
const TAG_ROOM = 16
const measureLift = (element: HTMLElement) => {
    let area = element.parentElement
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement
    if (!area) return 0
    const rect = measurePart(element)
    return Math.min(rect.height, Math.max(0, rect.top + rect.height + TAG_ROOM - area.getBoundingClientRect().bottom))
}

const findElement = (frame: HTMLElement, part: PartRef) =>
    frame.querySelector<HTMLElement>(`[data-range="${keyOf(part.range)}"]${part.type ? `[data-node="${part.type}"]` : ''}`)

const findPart = (target: EventTarget | null, frame: HTMLElement | null) => {
    const element = (target as HTMLElement | null)?.closest?.('[data-range]') as HTMLElement | null
    return element && frame?.contains(element) ? element : null
}

const findNode = (root: RangedNode, type: string | undefined, range: number[]): RangedNode | null => {
    // a written text in a template is shown without the quote and the `${` in its range
    if (root.type === type && (type === 'TemplateElement' || (root.range?.[0] === range[0] && root.range?.[1] === range[1]))) return root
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

// The name of a part: a badge just below the bottom left of its ring. It is low enough to fit in
// the gap between two rows. `lift` moves it up, for a long part whose end is out of view.
const Tag: React.FC<{ box: PartBox, lift?: number }> = ({ box, lift = 0 }) => (
    <span
        className={cn('absolute left-0 top-full h-[13px] whitespace-nowrap rounded-[5px] px-1.5 font-sans text-[11px] font-medium leading-[13px] text-white shadow-xs transition-colors duration-200', getTone(box.id).tag)}
        style={{ marginTop: 1 - lift }}
    >
        {box.label}
    </span>
)

// Shows any part of the code, from one number to the whole program, built from one component
// per type of node. Statements stand on their own rows; the pieces inside them sit in boxes, so
// the parts can be told apart. With the state of a step, parts that have a value by now show
// that value, like an equation being solved.
const CodeView: React.FC<CodeViewProps> = ({ code, node, state = null, isInteractive = !state, picked = null, isPickedNamed = false, onPick, onHover, marked = NO_PARTS, className }) => {
    const { level } = useLevel()
    const frameRef = useRef<HTMLDivElement>(null)
    const [hover, setHover] = useState<PartBox | null>(null)
    // the last part hovered, so its ring keeps its color and name while it fades
    const [lastHover, setLastHover] = useState<PartBox | null>(null)
    const [lift, setLift] = useState(0)
    const [pickedBox, setPickedBox] = useState<PartBox | null>(null)
    const [lastPicked, setLastPicked] = useState<PartBox | null>(null)
    const [washes, setWashes] = useState<PartBox[]>([])
    // the parts the hovered part works on
    const [operands, setOperands] = useState<Box[]>([])
    const blurredRef = useRef<HTMLElement[]>([])
    // counts up when the view changes size, so the boxes are measured again
    const [resizes, setResizes] = useState(0)
    // kept between moves of the mouse, which change only the boxes around the code
    const drawn = useMemo(() => {
        const range: Range = node.type === 'Program' ? [0, code.length] : (node as RangedNode).range
        return (
            <CodeContext.Provider value={{ code, state, isInFocus: false, level }}>
                <Node node={{ ...(node as RangedNode), range }} />
            </CodeContext.Provider>
        )
    }, [code, node, state, level])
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
    }, [pickedKey, code, state, level, resizes])

    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        if (!frame || marked.length === 0) {
            setWashes(current => (current.length === 0 ? current : []))
            return
        }
        setWashes(marked.map(part => measureBox(findElement(frame, part), frame)).filter(box => box !== null))
    }, [markedKey, code, state, resizes])

    // While a part is under the mouse, only its own signs stay sharp. The blur is set on the few
    // elements around it by hand, so pointing at code does not draw the whole program again.
    useBrowserLayoutEffect(() => {
        const frame = frameRef.current
        const root = frame?.querySelector<HTMLElement>('[data-range]')
        const pointing = frame && root && hover?.element.isConnected ? readPointing(hover.element, root) : null
        const blurred = pointing?.blurred ?? []
        for (const element of blurredRef.current) if (!blurred.includes(element)) element.dataset.blur = 'off'
        for (const element of blurred) element.dataset.blur = 'on'
        blurredRef.current = blurred
        setOperands(current => (frame && pointing ? pointing.operands.map(element => measureOperand(element, frame)) : current.length === 0 ? current : []))
    }, [hover, code, state, resizes])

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
        if (element) setLift(measureLift(element))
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
        if (found) onPick(isSameRange(found.range, part.range) ? found : { ...found, range: part.range }, part)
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
            {drawn}
            {washes.map(box => (
                <span
                    key={box.key}
                    data-wash=''
                    aria-hidden='true'
                    className={cn('pointer-events-none absolute -z-10 rounded-lg', getTone(box.id).wash)}
                    style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
                />
            ))}
            {hover && operands.map(box => (
                <span
                    key={`${box.left}-${box.top}`}
                    data-operand=''
                    aria-hidden='true'
                    className={cn('pointer-events-none absolute -z-10 rounded-lg animate-in fade-in duration-150 motion-reduce:animate-none', getTone(hover.id).wash)}
                    style={box}
                />
            ))}
            <GlideBox box={hover ? null : pickedBox} className={cn('rounded-lg ring-2 ring-inset transition-colors duration-200', kept && getTone(kept.id).picked)}>
                {isPickedNamed && kept && !hover && <Tag box={kept} />}
            </GlideBox>
            <GlideBox box={hover} className={cn('z-10 rounded-lg ring-2 ring-inset transition-shadow duration-200', ringed && getTone(ringed.id).ring)}>
                {ringed && <Tag box={ringed} lift={lift} />}
            </GlideBox>
        </div>
    )
}

export default CodeView
