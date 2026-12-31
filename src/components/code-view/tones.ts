// One color per group of the cheat sheet. A part of the code and the cheat sheet entry that
// explains it wear the same color, so the eye links the two.

export type Group = 'st' | 'exp' | 'data'

export type Tone = {
    // the ring around a part under the mouse, and the name tag on it
    ring: string
    tag: string
    // a part that stays picked
    picked: string
    // the wash over every part of one kind
    wash: string
    // the same wash, for a shape that is drawn
    washFill: string
    // in the cheat sheet: the dot of the group, the words on the way to an entry, the marker
    // behind the entry and the line down to it
    dot: string
    ink: string
    marker: string
    rail: string
}

const TONES: Record<Group, Tone> = {
    st: {
        ring: 'ring-indigo-500',
        tag: 'bg-indigo-600',
        picked: 'bg-indigo-400/10 ring-indigo-400/70',
        wash: 'bg-indigo-400/20',
        washFill: 'fill-indigo-400/20',
        dot: 'bg-indigo-500',
        ink: 'text-indigo-700',
        marker: 'bg-indigo-100',
        rail: 'border-indigo-300',
    },
    exp: {
        ring: 'ring-teal-500',
        tag: 'bg-teal-600',
        picked: 'bg-teal-400/10 ring-teal-400/70',
        wash: 'bg-teal-400/25',
        washFill: 'fill-teal-400/25',
        dot: 'bg-teal-500',
        ink: 'text-teal-700',
        marker: 'bg-teal-100',
        rail: 'border-teal-300',
    },
    data: {
        ring: 'ring-sky-500',
        tag: 'bg-sky-600',
        picked: 'bg-sky-400/10 ring-sky-400/70',
        wash: 'bg-sky-400/25',
        washFill: 'fill-sky-400/25',
        dot: 'bg-sky-500',
        ink: 'text-sky-700',
        marker: 'bg-sky-100',
        rail: 'border-sky-300',
    },
}

// For a part that no cheat sheet entry explains, like a { } block.
const PLAIN: Tone = {
    ring: 'ring-slate-400',
    tag: 'bg-slate-600',
    picked: 'bg-slate-400/10 ring-slate-400/70',
    wash: 'bg-slate-400/20',
    washFill: 'fill-slate-400/20',
    dot: 'bg-slate-400',
    ink: 'text-slate-700',
    marker: 'bg-slate-100',
    rail: 'border-slate-300',
}

// The group of a cheat sheet entry: 'exp' for 'exp-read-var'.
export const getGroup = (id: string | null | undefined): Group | null => {
    const group = id?.split('-')[0]
    return group === 'st' || group === 'exp' || group === 'data' ? group : null
}

export const getTone = (id: string | null | undefined): Tone => {
    const group = getGroup(id)
    return group ? TONES[group] : PLAIN
}
