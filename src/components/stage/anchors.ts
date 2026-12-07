import { Anchor } from '@/core/stepViews'

// Finds things on a card and says where they are, in the card's own pixels.
// Positions come from the layout, not from the screen, so they stay right while a card moves,
// while a value pops in, and however the viewer has turned the stack.

export type Box = {
    x: number
    y: number
    width: number
    height: number
    // how far the thing floats in front of its card
    lift: number
}

export const getBoxWithin = (element: HTMLElement, card: HTMLElement): Box => {
    let x = 0
    let y = 0
    let node: HTMLElement | null = element
    while (node && node !== card) {
        x += node.offsetLeft
        y += node.offsetTop
        node = node.offsetParent as HTMLElement | null
    }
    const lifted = element.closest<HTMLElement>('[data-lift]')
    const lift = lifted && card.contains(lifted) ? Number(lifted.dataset.lift) : 0
    return { x, y, width: element.offsetWidth, height: element.offsetHeight, lift }
}

const parseRange = (text: string | undefined) => (text ?? '').split(':').map(Number)

// The part of the code with exactly this range, or else the smallest part that holds it.
const findRanged = (card: HTMLElement, name: 'code' | 'summary', range: [number, number]) => {
    const parts = [...card.querySelectorAll<HTMLElement>(`[data-${name}]`)]
    const exact = parts.find(part => part.dataset[name] === `${range[0]}:${range[1]}`)
    if (exact) return exact
    return parts
        .map(part => ({ part, range: parseRange(part.dataset[name]) }))
        .filter(item => item.range[0] <= range[0] && item.range[1] >= range[1])
        .sort((a, b) => (a.range[1] - a.range[0]) - (b.range[1] - b.range[0]))[0]?.part ?? null
}

const last = <T,>(items: T[]): T | null => items.length > 0 ? items[items.length - 1] : null

// A variable is shown twice: as a chip in the header while its layer waits, and in the memory
// panel. The chip wins, because the panel of a waiting layer is hidden behind the layers in front.
// With two variables of the same name, the newest one wins.
const findVariable = (card: HTMLElement, name: string) => {
    const matches = (attribute: string) =>
        [...card.querySelectorAll<HTMLElement>(`[${attribute}]`)].filter(item => item.getAttribute(attribute) === name)
    return last(matches('data-chip')) ?? last(matches('data-memory'))
}

export const findAnchor = (card: HTMLElement, anchor: Anchor): HTMLElement | null => {
    if (anchor.place === 'memory') return findVariable(card, anchor.name)
    if (anchor.place === 'result') return card.querySelector<HTMLElement>('[data-result]')
    return findRanged(card, anchor.place, anchor.range) ?? (anchor.place === 'summary' ? card.querySelector<HTMLElement>('[data-title]') : null)
}

// The part of a card's code that is in focus: for a waiting layer, the call it waits for.
export const getFocusBox = (card: HTMLElement): Box | null => {
    const parts = [...card.querySelectorAll<HTMLElement>('[data-code][data-focus]')]
    if (parts.length === 0) return null
    const boxes = parts.map(part => getBoxWithin(part, card))
    const x = Math.min(...boxes.map(box => box.x))
    const y = Math.min(...boxes.map(box => box.y))
    return {
        x,
        y,
        width: Math.max(...boxes.map(box => box.x + box.width)) - x,
        height: Math.max(...boxes.map(box => box.y + box.height)) - y,
        lift: 0,
    }
}
