import React, { RefObject, useEffect, useLayoutEffect, useState } from 'react'
import type { Crowd, StepView } from '@/core/stepViews'
import { Metrics, Place, Rect, SHELF, Size, Wire, routeWire } from '@/components/stage/geometry'
import { Places } from '@/components/stage/canvas'
import { getBoxWithin } from '@/components/stage/anchors'
import { getSigil } from '@/components/stage/sigils'
import { getFace } from '@/components/stage/faces'
import { Film } from '@/components/stage/motion'
import { getAround, layoutScrolls, routeSpirit } from '@/components/stage/paper'
import { LinkSource, findPath } from '@/components/stage/wires'

// What the pointer is on. A link shows its line to the object it leads to, and to nothing else:
// the other links to that object stay as they are. A row of an object also shows the way to it,
// from the variable it starts at. Both ends of a line light up in the color of the object: the
// ghost comes to life and looks like the object itself (see `data-lit` in index.css).

// A line from a link to what it leads to, in its color, at the scale of the cards around it.
export type PointedWire = Wire & { ref: number, color: string, scale: number }
// What lights up, in which color: the box or the card itself, not a frame around it.
type Light = { element: HTMLElement, color: string }
export type Trace = { wires: PointedWire[], lights: Light[] }

// What can be pointed at: a link anywhere, a row of an object, or the box of a variable.
const POINTED = '[data-link], [data-entry-row], [data-cell]'
// how far beside a variable's box its line goes down, on a narrow screen: half the gap between two
const WIRE_OUT = 4

type Options = {
    sceneRef: RefObject<HTMLDivElement | null>
    view: StepView
    film: Film | null
    code: string
    crowd: Crowd
    metrics: Metrics
    places: Places
    sizes: Map<number, Size>
    shelf: Place | null
    scrolls: Place | null
    scrollWidth: number
    peek: { callId: number, refs: number[], place: Place } | null
}

const findAll = (parent: Element, selector: string) => [...parent.querySelectorAll<HTMLElement>(selector)]

// What the pointer is on, of the things `selector` finds. A finger does not point, it taps: what
// it tapped stays pointed at until it taps something else.
export const usePointed = (selector: string) => {
    const [pointed, setPointed] = useState<HTMLElement | null>(null)

    useEffect(() => {
        if (!pointed) return
        const letGo = (event: PointerEvent) => {
            if (event.pointerType === 'touch' && !(event.target as Element).closest(selector)) setPointed(null)
        }
        document.addEventListener('pointerdown', letGo)
        return () => document.removeEventListener('pointerdown', letGo)
    }, [pointed, selector])

    const pointAt = (event: React.PointerEvent) => setPointed((event.target as HTMLElement).closest<HTMLElement>(selector))

    return {
        pointed,
        setPointed,
        pointers: {
            onPointerDown: (event: React.PointerEvent) => { if (event.pointerType === 'touch') pointAt(event) },
            onPointerOver: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') pointAt(event) },
            onPointerLeave: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') setPointed(null) },
        },
    }
}

export const usePointedLinks = ({ sceneRef, view, film, code, crowd, metrics, places, sizes, shelf, scrolls, scrollWidth, peek }: Options) => {
    const { pointed, setPointed, pointers } = usePointed(POINTED)
    const [trace, setTrace] = useState<Trace | null>(null)

    useLayoutEffect(() => {
        const scene = sceneRef.current
        if (!scene || !pointed) return setTrace(null)
        // The step took away what the pointer was on.
        if (!scene.contains(pointed)) return setPointed(null)

        const zone = scene.querySelector<HTMLElement>('[data-zone]')
        const peekZone = scene.querySelector<HTMLElement>('[data-peek-zone]')
        // Where an element stands on the canvas, and how big the things around it are drawn.
        const findHolder = (element: HTMLElement): { holder: HTMLElement, place: Place } | null => {
            const holder = element.closest<HTMLElement>('[data-layer], [data-zone], [data-peek-zone]')
            const place = !holder ? null : holder === zone ? shelf : holder === peekZone ? peek?.place : places.get(Number(holder.dataset.layer))?.card
            return holder && place ? { holder, place } : null
        }
        const locate = (element: HTMLElement): { rect: Rect, scale: number } | null => {
            const found = findHolder(element)
            if (!found) return null
            const { place } = found
            const box = getBoxWithin(element, found.holder)
            return { rect: { x: place.x + box.x * place.scale, y: place.y + box.y * place.scale, width: box.width * place.scale, height: box.height * place.scale }, scale: place.scale }
        }

        const pointedLayer = pointed.closest<HTMLElement>('[data-layer]')
        // Beside a call that has a peek, its objects are the ones in the peek: not the ones far away.
        const isNear = !!peek && (peekZone?.contains(pointed) || Number(pointedLayer?.dataset.layer) === peek.callId)
        const findObject = (ref: number) => {
            const near = isNear ? peekZone?.querySelector<HTMLElement>(`[data-object="${ref}"]`) : null
            const object = near ?? zone?.querySelector<HTMLElement>(`[data-object="${ref}"]`)
            if (object || !zone) return object ?? null
            // It is not drawn, because there are very many: the card that counts it stands for it.
            const next = view.objects.findIndex(item => item.ref > ref)
            const counting = view.objects[(next < 0 ? view.objects.length : next) - 1]
            return counting?.more !== undefined ? zone.querySelector<HTMLElement>(`[data-counts="${counting.ref}"]`) : null
        }
        const findRow = (ref: number, key: string) => {
            const object = findObject(ref)
            return object ? findAll(object, '[data-entry-row]').find(row => row.dataset.entryRow === key) ?? null : null
        }
        const findBox = (source: LinkSource): HTMLElement | null => {
            if ('ref' in source) return findRow(source.ref, source.key)
            const card = scene.querySelector(`[data-layer="${source.layerId}"]`)
            const slot = card && findAll(card, '[data-memory]').find(item => item.dataset.memory === source.name && Number(item.dataset.scope) === source.scope)
            return slot?.closest<HTMLElement>('[data-cell]') ?? null
        }
        const findToken = (element: HTMLElement) => element.matches('[data-link]')
            ? element
            : findAll(element, '[data-link]').find(token => !token.closest('[aria-hidden="true"]')) ?? null

        const wires: PointedWire[] = []
        const lights: Light[] = []
        const light = (element: HTMLElement | null | undefined, color: string) => {
            if (element) lights.push({ element, color })
        }
        const findFace = (element: HTMLElement) => element.querySelector<HTMLElement>('[data-character], [data-sigil], [data-spirit]')
        // Draws the line of a link and wakes the faces at its two ends. Gives what it leads to.
        const connect = (token: HTMLElement): Light | null => {
            const ref = Number(token.dataset.link)
            const from = locate(token)
            const position = view.scrolls.findIndex(item => item.ref === ref && !item.more)
            if (position >= 0) {
                if (!from || !scrolls) return null
                const { x, y, width, height } = layoutScrolls(code, view.scrolls, scrollWidth, metrics.isNarrow)[position]
                const { scale } = scrolls
                const rect = { x: scrolls.x + x * scale, y: scrolls.y + y * scale, width: width * scale, height: height * scale }
                const color = getSigil(view.scrolls[position].mark).color
                const element = scene.querySelector<HTMLElement>(`[data-scroll="${ref}"]`)
                light(findFace(token), color)
                light(element && findFace(element), color)
                // From an object, which stands at the right of the main program, it goes round that card.
                const card = token.closest<HTMLElement>('[data-layer]')
                const id = card ? Number(card.dataset.layer) : view.layers[0]?.id
                const place = id === undefined ? undefined : places.get(id)?.card
                const size = id === undefined ? undefined : sizes.get(id)
                const around = place && size && getAround(place, size, metrics)
                if (around && !card) around.lane = around.card.x + around.card.width + (SHELF.gap / 2) * place.scale
                wires.push({ ref, ...routeSpirit(from.rect, rect, metrics.isNarrow, around), color, scale: from.scale })
                return element && { element, color }
            }
            const target = findObject(ref)
            const to = target && locate(target)
            const targetZone = target && findHolder(target)
            if (!from || !target || !to || !targetZone) return null
            const { color } = getFace(crowd, ref)
            const card = token.closest<HTMLElement>('[data-layer]')
            const cardPlace = card && places.get(Number(card.dataset.layer))?.card
            // The line stays off the other variables: beside the code, or in rows under it on a narrow screen.
            const own = token.closest<HTMLElement>('[data-cell], [data-entry-row]')
            const box = own && locate(own)?.rect
            const others = card ? findAll(card, '[data-cell]').filter(cell => cell !== own).flatMap(cell => locate(cell)?.rect ?? []) : []
            light(findFace(token), color)
            // the first character on the card is its own
            light(findFace(target), color)
            wires.push({
                ref,
                ...routeWire(from.rect, to.rect, {
                    isFromObject: !card,
                    lane: 0,
                    zoneTop: targetZone.place.y,
                    ...(metrics.isNarrow ? { under: others } : { beside: others }),
                    exit: box ? box.x + box.width + WIRE_OUT * (cardPlace?.scale ?? 0) : undefined,
                }),
                color,
                scale: from.scale,
            })
            return { element: target, color }
        }

        // Places are read at the end of the film, where everything comes to rest.
        const moment = film?.getTime() ?? 0
        film?.seek(film.getLength())

        const row = pointed.closest<HTMLElement>('[data-entry-row]')
        const object = row?.closest<HTMLElement>('[data-object]')
        if (row && object) {
            const ref = Number(object.dataset.object)
            for (const source of findPath(view, ref) ?? []) {
                const box = findBox(source)
                const token = box && findToken(box)
                const link = token && connect(token)
                if (box && link) light(box, link.color)
            }
            const token = findToken(row)
            // a row that links back to an object on the way has its line already
            const isKnown = token && wires.some(wire => wire.ref === Number(token.dataset.link))
            const link = token && !isKnown ? connect(token) : null
            light(row, link?.color ?? getFace(crowd, ref).color)
            if (link) lights.push(link)
        } else {
            const token = findToken(pointed)
            const link = token && connect(token)
            if (link) {
                light(pointed.closest<HTMLElement>('[data-cell]'), link.color)
                lights.push(link)
            }
        }

        film?.seek(moment)
        setTrace(wires.length > 0 || lights.length > 0 ? { wires, lights } : null)
    }, [sceneRef, pointed, setPointed, view, film, code, crowd, metrics, places, sizes, shelf, scrolls, scrollWidth, peek])

    useLayoutEffect(() => {
        trace?.lights.forEach(({ element, color }) => {
            element.dataset.lit = ''
            element.style.setProperty('--lit', color)
        })
        return () => trace?.lights.forEach(({ element }) => {
            delete element.dataset.lit
            element.style.removeProperty('--lit')
        })
    }, [trace])

    return { trace, pointers }
}
