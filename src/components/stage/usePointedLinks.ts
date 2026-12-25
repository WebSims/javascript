import React, { RefObject, useEffect, useLayoutEffect, useState } from 'react'
import type { Crowd, StepView } from '@/core/stepViews'
import { Metrics, Place, Rect, Wire, routeWire } from '@/components/stage/geometry'
import { Places } from '@/components/stage/canvas'
import { getBoxWithin } from '@/components/stage/anchors'
import { getSealColor } from '@/components/stage/colors'
import { getFace } from '@/components/stage/faces'
import { Film } from '@/components/stage/motion'
import { layoutScrolls, routeSeal } from '@/components/stage/paper'
import { LinkSource, findPath } from '@/components/stage/wires'

// What the pointer is on. A link shows its line to the object it leads to, and to nothing else:
// the other links to that object stay as they are. A row of an object also shows the way to it,
// from the variable it starts at.

// A line from a link to what it leads to, in its color, at the scale of the cards around it.
export type PointedWire = Wire & { ref: number, color: string, scale: number }
export type Ring = { rect: Rect, color: string, scale: number }
export type Trace = { wires: PointedWire[], rings: Ring[] }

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
    shelf: Place | null
    scrolls: Place | null
    scrollWidth: number
    peek: { callId: number, refs: number[], place: Place } | null
}

const findAll = (parent: Element, selector: string) => [...parent.querySelectorAll<HTMLElement>(selector)]

export const usePointedLinks = ({ sceneRef, view, film, code, crowd, metrics, places, shelf, scrolls, scrollWidth, peek }: Options) => {
    const [pointed, setPointed] = useState<HTMLElement | null>(null)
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
        const rings: Ring[] = []
        const ringOf = (element: HTMLElement, color: string) => {
            const spot = locate(element)
            if (spot) rings.push({ ...spot, color })
        }
        // Draws the line of a link. Gives the ring around what it leads to, in the color of the line.
        const connect = (token: HTMLElement): Ring | null => {
            const ref = Number(token.dataset.link)
            const from = locate(token)
            const position = view.scrolls.findIndex(item => item.ref === ref && !item.more)
            if (position >= 0) {
                if (!from || !scrolls) return null
                const { x, y, width, height } = layoutScrolls(code, view.scrolls, scrollWidth, metrics.isNarrow)[position]
                const { scale } = scrolls
                const rect = { x: scrolls.x + x * scale, y: scrolls.y + y * scale, width: width * scale, height: height * scale }
                const color = getSealColor(view.scrolls[position].mark)
                wires.push({ ref, ...routeSeal(from.rect, rect), color, scale: from.scale })
                return { rect, color, scale }
            }
            const target = findObject(ref)
            const to = target && locate(target)
            const targetZone = target && findHolder(target)
            if (!from || !target || !to || !targetZone) return null
            const { color } = getFace(crowd, ref)
            const card = token.closest<HTMLElement>('[data-layer]')
            const cardPlace = card && places.get(Number(card.dataset.layer))?.card
            // On a narrow screen memory has rows: the line goes around the variables of the rows below.
            const own = card && metrics.isNarrow ? token.closest<HTMLElement>('[data-cell]') : null
            const box = own && locate(own)?.rect
            const under = card && own ? findAll(card, '[data-cell]').filter(cell => cell !== own).flatMap(cell => locate(cell)?.rect ?? []) : []
            wires.push({
                ref,
                ...routeWire(from.rect, to.rect, {
                    isFromObject: !card,
                    lane: 0,
                    zoneTop: targetZone.place.y,
                    under,
                    exit: box && cardPlace ? box.x + box.width + WIRE_OUT * cardPlace.scale : undefined,
                }),
                color,
                scale: from.scale,
            })
            return { ...to, color }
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
                if (box && link) ringOf(box, link.color)
            }
            const token = findToken(row)
            // a row that links back to an object on the way has its line already
            const isKnown = token && wires.some(wire => wire.ref === Number(token.dataset.link))
            const link = token && !isKnown ? connect(token) : null
            ringOf(row, link?.color ?? getFace(crowd, ref).color)
            if (link) rings.push(link)
        } else {
            const token = findToken(pointed)
            const link = token && connect(token)
            if (link) {
                ringOf(pointed.closest<HTMLElement>('[data-cell]') ?? token, link.color)
                rings.push(link)
            }
        }

        film?.seek(moment)
        setTrace(wires.length > 0 || rings.length > 0 ? { wires, rings } : null)
    }, [sceneRef, pointed, view, film, code, crowd, metrics, places, shelf, scrolls, scrollWidth, peek])

    // A finger does not point, it taps: what it tapped stays shown until it taps something else.
    useEffect(() => {
        if (!pointed) return
        const letGo = (event: PointerEvent) => {
            if (event.pointerType === 'touch' && !(event.target as Element).closest(POINTED)) setPointed(null)
        }
        document.addEventListener('pointerdown', letGo)
        return () => document.removeEventListener('pointerdown', letGo)
    }, [pointed])

    const pointAt = (event: React.PointerEvent) => setPointed((event.target as HTMLElement).closest<HTMLElement>(POINTED))

    return {
        trace,
        pointers: {
            onPointerDown: (event: React.PointerEvent) => { if (event.pointerType === 'touch') pointAt(event) },
            onPointerOver: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') pointAt(event) },
            onPointerLeave: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') setPointed(null) },
        },
    }
}
