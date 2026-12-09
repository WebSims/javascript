import { RunTree } from '@/core/runTree'
import { CallPlace, Camera, Rect, Size, TREE, moveCamera } from '@/components/stage/geometry'

// A run can have very many calls, and the canvas can't draw a card for each of them. So it draws
// what can be seen: the calls that are on the screen, or near it, each with as much detail as
// its size on the screen can show.

// How a call is drawn: its whole card; only its name and its answer, when the card is too small
// to read; or only its colour, when the name is too small to read too.
export type Detail = 'card' | 'far' | 'dot'

// The calls that are drawn, and how.
export type Sight = Map<number, Detail>

// The far look comes over a card that is drawn smaller than `from`, as a share of its real size.
// It covers the card fully once the card is `1 / rise` smaller than that.
export const FAR_LOOK = { from: 0.34, rise: 40 }

export const SIGHT = {
    // A card drawn smaller than this, as a share of its real size, shows only its name and answer.
    // The far look covers the whole card by then, so nothing shows when one takes the other's place.
    far: 0.3,
    // Drawn smaller than this, only its colour is left.
    dot: 0.06,
    // A card less than this many pixels wide on the screen is not drawn.
    minWidth: 2,
    // What is off the screen by less than this share of the screen is drawn too, so that a
    // small move of the camera finds it there.
    margin: 0.5,
}

const RANK: Record<Detail, number> = { dot: 1, far: 2, card: 3 }

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

// The part of the canvas a camera shows, with the margin around it.
export const getViewRect = (camera: Camera, stage: Size, margin = SIGHT.margin): Rect => {
    const width = stage.width * (1 + 2 * margin) / camera.zoom
    const height = stage.height * (1 + 2 * margin) / camera.zoom
    return { x: camera.x - width / 2, y: camera.y - height / 2, width, height }
}

export const getDetail = (onScreen: number): Detail => onScreen >= SIGHT.far ? 'card' : onScreen >= SIGHT.dot ? 'far' : 'dot'

type Laid = {
    tree: RunTree
    places: Map<number, CallPlace>
    sizes: Map<number, Size>
}

// What the cameras see of the calls made up to the step `index`. With more than one camera, a
// call is drawn the way the camera that sees it best needs it: the cameras are the places a
// flight of the camera passes.
export const getSight = ({ tree, places, sizes }: Laid, cameras: Camera[], stage: Size, index: number): Sight => {
    const sight: Sight = new Map()
    if (tree.rootId === null || stage.width <= 0 || stage.height <= 0) return sight
    const looks = cameras.map(camera => ({ zoom: camera.zoom, view: getViewRect(camera, stage) }))
    const waiting = [tree.rootId]

    while (waiting.length > 0) {
        const id = waiting.pop() as number
        const call = tree.calls.get(id)
        const place = places.get(id)
        const size = sizes.get(id)
        if (!call || !place || !size) continue
        const { x, y, scale } = place.card
        const card = { x, y: y - TREE.tab * scale, width: size.width * scale, height: (size.height + TREE.tab) * scale }
        let isNear = false
        let detail: Detail | null = null
        for (const look of looks) {
            const onScreen = scale * look.zoom
            // Too small to see, and so is every call under it. Or all of it is somewhere else.
            if (onScreen * size.width < SIGHT.minWidth || !overlaps(place.box, look.view)) continue
            isNear = true
            if (!overlaps(card, look.view)) continue
            const seen = getDetail(onScreen)
            if (!detail || RANK[seen] > RANK[detail]) detail = seen
        }
        if (!isNear) continue
        if (detail) sight.set(id, detail)
        // The calls a call made are kept in the order it made them.
        for (const child of call.children) {
            if ((tree.calls.get(child)?.firstStep ?? Infinity) > index) break
            waiting.push(child)
        }
    }
    return sight
}

// What both sights see, each call the way the sight that sees it best needs it. Gives `sight`
// itself back when `more` adds nothing to it.
export const uniteSights = (sight: Sight, more: Sight): Sight => {
    let united: Sight | null = null
    for (const [id, detail] of more) {
        const known = sight.get(id)
        if (known && RANK[known] >= RANK[detail]) continue
        united ??= new Map(sight)
        united.set(id, detail)
    }
    return united ?? sight
}

// Places a flight of the camera passes, both ends included.
export const getFlightPath = (from: Camera, to: Camera): Camera[] =>
    [0, 0.25, 0.5, 0.75, 1].map(amount => moveCamera(from, to, amount))
