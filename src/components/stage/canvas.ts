import { useMemo } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { StepView, ValueType, collectTypes } from '@/core/stepViews'
import { RunTree, buildRunTree } from '@/core/runTree'
import {
    CallPlace,
    Camera,
    Margins,
    Metrics,
    Place,
    Rect,
    SHELF,
    Size,
    countLines,
    fitCamera,
    getCardHeight,
    getFocusRect,
    getMetrics,
    getShelfSize,
    layoutCalls,
    layoutShelf,
    uniteRects,
} from '@/components/stage/geometry'

// The card the camera follows is never drawn bigger than this.
const MAX_CARD_SCALE = 1.3

// The whole run, laid out on the canvas once. Nothing on the canvas moves while the program
// runs: only the camera does.
export type Canvas = {
    views: StepView[]
    code: string
    metrics: Metrics
    maxScopeIndex: number
    tree: RunTree
    sizes: Map<number, Size>
    places: Map<number, CallPlace>
    // where the objects stand, and the room they ever take
    shelfPlace: Place
    shelfRect: Rect | null
    // the main program with everything under and beside it
    bounds: Rect
    // the scale of the smallest card
    smallest: number
    types: Set<ValueType>
}

export const layoutCanvas = (views: StepView[], code: string, maxScopeIndex: number, isNarrow: boolean): Canvas => {
    const metrics = getMetrics(code, isNarrow)
    const tree = buildRunTree(views)
    const sizes = new Map<number, Size>()
    tree.calls.forEach(call => sizes.set(call.id, {
        width: metrics.cardWidth,
        height: getCardHeight(countLines(code, call.codeRange), call.cellCount, metrics),
    }))
    const rootSize = tree.rootId !== null ? sizes.get(tree.rootId) : undefined
    const shelves = views.map(item => getShelfSize(item.objects))
    const shelfSize = { width: Math.max(0, ...shelves.map(shelf => shelf.width)), height: Math.max(0, ...shelves.map(shelf => shelf.height)) }
    const hasShelf = shelfSize.height > 0

    const places: Map<number, CallPlace> = tree.rootId === null ? new Map() : layoutCalls(
        tree.rootId,
        id => tree.calls.get(id)?.children ?? [],
        id => {
            const size = sizes.get(id) ?? { width: metrics.cardWidth, height: 0 }
            if (id !== tree.rootId || !hasShelf) return size
            // The calls the main program makes stand under the objects too: beside the main
            // program on a wide screen, under it on a narrow one.
            return {
                width: size.width,
                height: metrics.isNarrow ? size.height + SHELF.gap + shelfSize.height : Math.max(size.height, shelfSize.height),
            }
        },
    )
    const root = tree.rootId !== null ? places.get(tree.rootId) : undefined
    const shelfPlace: Place = !root || !rootSize
        ? { x: 0, y: 0, scale: 1 }
        : metrics.isNarrow
            ? { x: root.card.x + SHELF.indent, y: root.card.y + rootSize.height + SHELF.gap, scale: 1 }
            : { x: root.card.x + rootSize.width + SHELF.gap, y: root.card.y, scale: 1 }
    const shelfRect: Rect | null = hasShelf ? { x: shelfPlace.x, y: shelfPlace.y, ...shelfSize } : null
    const rects = [...(root ? [root.box] : []), ...(shelfRect ? [shelfRect] : [])]

    return {
        views,
        code,
        metrics,
        maxScopeIndex,
        tree,
        sizes,
        places,
        shelfPlace,
        shelfRect,
        bounds: rects.length > 0 ? uniteRects(rects) : { x: 0, y: 0, width: 1, height: 1 },
        smallest: Math.min(1, ...[...places.values()].map(place => place.card.scale)),
        types: collectTypes(views),
    }
}

// The canvas of the program in the simulator.
export const useCanvas = (isNarrow: boolean): Canvas => {
    const { steps, stepViews, stepsCode } = useSimulatorStore()
    const maxScopeIndex = useMemo(() => Math.max(0, ...steps.map(step => step.scopeIndex)), [steps])
    return useMemo(() => layoutCanvas(stepViews, stepsCode, maxScopeIndex, isNarrow), [stepViews, stepsCode, maxScopeIndex, isNarrow])
}

// The camera that shows the whole run.
export const getOverview = (canvas: Canvas, stage: Size, margins: Margins) => fitCamera(canvas.bounds, stage, margins, 1.2)

// The camera that follows the run, at one step: it shows the call that is running then.
export const getCameraAt = (canvas: Canvas, index: number, stage: Size, margins: Margins): Camera => {
    const { tree, views, metrics, shelfRect, shelfPlace } = canvas
    const view = views[index]
    const activeId = view?.layers[view.layers.length - 1]?.id ?? tree.rootId
    const call = activeId !== null ? tree.calls.get(activeId) : undefined
    const place = call && canvas.places.get(call.id)?.card
    const size = call && canvas.sizes.get(call.id)
    if (!view || !call || !place || !size) return getOverview(canvas, stage, margins)

    // The calls it made come into view under it once the first of them has been made.
    const hasCalls = call.children.some(id => (tree.calls.get(id)?.firstStep ?? Infinity) <= index)
    const own = getFocusRect(place, size, call.parentId !== null, hasCalls)
    const maxZoom = MAX_CARD_SCALE / place.scale
    if (call.parentId !== null || !shelfRect) return fitCamera(own, stage, margins, maxZoom)

    // The objects stand beside the main program and belong in its view.
    if (!metrics.isNarrow) return fitCamera(uniteRects([own, shelfRect]), stage, margins, maxZoom)

    // On a narrow screen they stand under it. The ones this step made or changed come into view,
    // and so does as much of the others as there is room for.
    const before = new Set((views[index - 1]?.objects ?? []).map(object => object.ref))
    const touched = layoutShelf(view.objects)
        .filter((_, position) => !before.has(view.objects[position].ref) || view.objects[position].entries.some(entry => entry.changed))
        .map(rect => ({ ...rect, x: rect.x + shelfPlace.x, y: rect.y + shelfPlace.y }))
    const rect = uniteRects([own, ...touched])
    const zoom = Math.min(maxZoom, (stage.width - 2 * margins.x) / rect.width)
    const room = (stage.height - margins.top - margins.bottom) / zoom
    const bottom = shelfRect.y + shelfRect.height
    return fitCamera({ ...rect, height: Math.min(Math.max(rect.height, room), bottom - rect.y) }, stage, margins, maxZoom)
}
