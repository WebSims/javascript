import { ValueType } from '@/core/stepViews'

// What the boxes that hold values are made of (see Box.tsx), and how their paper labels are lit.

// a color that changes from the top of a part to its bottom
type Fade = readonly [string, string]

export type BoxLook = {
    // the edges of the walls, seen from above: they catch the light
    edge: string
    // inside: the wall at the back, the walls at the left and the right, and the floor
    back: Fade
    sides: Fade
    floor: Fade
    front: Fade
}

export const CARDBOARD: BoxLook = {
    edge: '#efd3a8',
    back: ['#b98a55', '#a37441'],
    sides: ['#a87a47', '#c0915c'],
    floor: ['#8a5f32', '#99703f'],
    front: ['#dcb581', '#cd9f67'],
}

export const STEEL: BoxLook = {
    edge: '#eef2f7',
    back: ['#8492a6', '#6f7e94'],
    sides: ['#74839a', '#93a1b4'],
    floor: ['#56647a', '#66758b'],
    front: ['#c5ced9', '#a9b6c5'],
}

// What a plain value is printed in: the color of its type, dark enough to read on paper.
export const INKS: Record<ValueType, string> = {
    number: '#075985',
    string: '#9f1239',
    boolean: '#5b21b6',
    undefined: '#64748b',
    null: '#475569',
    symbol: '#92400e',
    function: '#115e59',
    object: '#1e293b',
    array: '#1e293b',
    promise: '#1e293b',
}

// Amber marks what this step touches, on the label only: the box and what it holds keep their look.
export const PLAIN_LABEL = { backgroundColor: 'rgb(255, 253, 245)' }
const READ_LABEL = { backgroundColor: 'rgb(253, 224, 71)' }
const CHANGED_LABEL = { backgroundColor: 'rgb(251, 191, 36)' }
// the item a loop is at
const CURRENT_LABEL = { backgroundColor: 'rgb(125, 211, 252)' }

type Touched = { changed: boolean, read?: boolean, isCurrent?: boolean }

export const getLabelLook = (cell: Touched | undefined) =>
    cell?.changed ? CHANGED_LABEL : cell?.isCurrent ? CURRENT_LABEL : cell?.read ? READ_LABEL : PLAIN_LABEL
