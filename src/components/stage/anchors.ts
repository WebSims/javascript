import { Anchor } from '@/core/stepViews'

// Finds things on a card and says where they are, in the card's own pixels.
// Positions come from the layout, not from the screen, so they stay right while a value pops
// in, and wherever the camera is.

export type Box = {
    x: number
    y: number
    width: number
    height: number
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
    return { x, y, width: element.offsetWidth, height: element.offsetHeight }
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

// A variable in the card's memory. With two variables of the same name, the one of the given
// scope is meant, or else the newest one.
const findVariable = (card: HTMLElement, name: string, scope?: number) => {
    const named = [...card.querySelectorAll<HTMLElement>('[data-memory]')].filter(item => item.dataset.memory === name)
    return (scope !== undefined && named.find(item => Number(item.dataset.scope) === scope)) || last(named)
}

// The value of a row of an object, among the objects (`card` is where they all stand). The
// object's title stands in for a row that is not drawn.
const findRow = (card: HTMLElement, ref: number, key: string) => {
    const object = card.querySelector<HTMLElement>(`[data-object="${ref}"]`)
    if (!object) return null
    const row = [...object.querySelectorAll<HTMLElement>('[data-entry]')].find(item => item.dataset.entry === key)
    return row ?? object.querySelector<HTMLElement>('[data-object-title]')
}

const findAnchor = (card: HTMLElement, anchor: Anchor): HTMLElement | null => {
    if (anchor.place === 'memory') return findVariable(card, anchor.name, anchor.scope)
    if (anchor.place === 'object') return findRow(card, anchor.ref, anchor.key)
    // an answer lands on the value in the "gives back" badge, not on its words
    if (anchor.place === 'result') return card.querySelector<HTMLElement>('[data-result-value]') ?? card.querySelector<HTMLElement>('[data-result]')
    return findRanged(card, anchor.place, anchor.range) ?? (anchor.place === 'summary' ? card.querySelector<HTMLElement>('[data-title]') : null)
}

const uniteBoxes = (boxes: Box[]): Box | null => {
    if (boxes.length === 0) return null
    const x = Math.min(...boxes.map(box => box.x))
    const y = Math.min(...boxes.map(box => box.y))
    return {
        x,
        y,
        width: Math.max(...boxes.map(box => box.x + box.width)) - x,
        height: Math.max(...boxes.map(box => box.y + box.height)) - y,
    }
}

// The part of a card's code that is in focus: for a waiting layer, the call it waits for.
export const getFocusBox = (card: HTMLElement): Box | null =>
    uniteBoxes([...card.querySelectorAll<HTMLElement>('[data-code][data-focus]')].map(part => getBoxWithin(part, card)))

// Where a stretch of a card's code stands, however many parts it is cut into.
export const getCodeBox = (card: HTMLElement, range: [number, number]): Box | null => {
    const parts = [...card.querySelectorAll<HTMLElement>('[data-code]')].filter(part => {
        const [start, end] = parseRange(part.dataset.code)
        return start >= range[0] && end <= range[1]
    })
    if (parts.length > 0) return uniteBoxes(parts.map(part => getBoxWithin(part, card)))
    const holder = findRanged(card, 'code', range)
    return holder ? getBoxWithin(holder, card) : null
}

// The last line of a stretch of a card's code, without the room before its first letter. A
// call written over several lines is marked there: a mark in its middle would cross its code.
export const getLastLineBox = (card: HTMLElement, range: [number, number]): Box | null => {
    const boxes = [...card.querySelectorAll<HTMLElement>('[data-code]')]
        .filter(part => {
            const [start, end] = parseRange(part.dataset.code)
            return start >= range[0] && end <= range[1] && (part.textContent ?? '').trim() !== ''
        })
        .map(part => getBoxWithin(part, card))
    if (boxes.length === 0) return getCodeBox(card, range)
    const lowest = Math.max(...boxes.map(box => box.y + box.height / 2))
    const height = Math.min(...boxes.map(box => box.height))
    return uniteBoxes(boxes.filter(box => lowest - (box.y + box.height / 2) < height / 2))
}

// Where the start or the end of a flight stands on a card. A stretch of code counts even when
// values inside it have cut it into parts.
export const getAnchorBox = (card: HTMLElement, anchor: Anchor): Box | null => {
    if (anchor.place === 'code') return getCodeBox(card, anchor.range)
    const element = findAnchor(card, anchor)
    return element ? getBoxWithin(element, card) : null
}

