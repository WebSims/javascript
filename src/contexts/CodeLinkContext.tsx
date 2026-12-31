import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { Marked, PartInfo, isSamePart } from '@/components/code-view/marks'

// Code mode shows the same program twice: in the editor, which draws its parts on the text, and
// as entries in the cheat sheet. This links the two. A "spot" is what the learner points at:
// one part of the code, or one cheat sheet entry and with it every part of that kind.
type Spot =
    | (PartInfo & { from: 'code' | 'editor' })
    | { from: 'sheet', id: string }

type CodeLink = {
    // under the mouse right now
    hover: Spot | null
    // where the caret of the editor stands or, on a touch screen, what was tapped last
    pick: Spot | null
    // what everything shows: the hover or, without one, the pick
    spot: Spot | null
    // how often each entry shows up in the code, entries below it included
    counts: Record<string, number>
    setHover: (spot: Spot) => void
    // the mouse left the code or the cheat sheet; what the other one shows by then stays
    endHover: (from: Spot['from']) => void
    // A finger can't point, so there a tap does: the spot shows until the next tap. With a
    // mouse it does nothing, as pointing shows the spot already.
    tap: (spot: Spot | null) => void
    // the part the caret of the editor stands in; nothing only ends an earlier caret pick
    pickByCaret: (part: PartInfo | null) => void
    // the parts of the code that count for a cheat sheet entry
    setParts: (parts: Marked[]) => void
}

const CodeLinkContext = createContext<CodeLink | null>(null)

const isSameSpot = (a: Spot | null, b: Spot | null) => {
    if (a === b) return true
    if (!a || !b || a.from !== b.from || a.id !== b.id) return false
    return a.from === 'sheet' || b.from === 'sheet' || isSamePart(a, b)
}

// Whether there is a mouse, or something else that can point without a press.
const canPoint = () => window.matchMedia('(hover: hover)').matches

const keyOfParts = (parts: Marked[]) => parts.map(part => `${part.id}@${part.range[0]}:${part.range[1]}`).join(' ')

const NO_PARTS: Marked[] = []

export const CodeLinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [hover, setHoverState] = useState<Spot | null>(null)
    const [pick, setPickState] = useState<Spot | null>(null)
    const [parts, setPartsState] = useState<Marked[]>(NO_PARTS)

    const setHover = useCallback((spot: Spot) => {
        setHoverState(current => (isSameSpot(current, spot) ? current : spot))
    }, [])

    const endHover = useCallback((from: Spot['from']) => {
        setHoverState(current => (current?.from === from ? null : current))
    }, [])

    const tap = useCallback((spot: Spot | null) => {
        if (canPoint()) return
        setPickState(current => (isSameSpot(current, spot) ? current : spot))
    }, [])

    const pickByCaret = useCallback((part: PartInfo | null) => {
        const spot: Spot | null = part ? { ...part, from: 'editor' } : null
        setPickState(current => {
            if (!spot) return current?.from === 'editor' ? null : current
            return isSameSpot(current, spot) ? current : spot
        })
    }, [])

    const setParts = useCallback((next: Marked[]) => {
        setPartsState(current => (keyOfParts(current) === keyOfParts(next) ? current : next))
    }, [])

    // Escape ends the pick.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setPickState(null)
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    const counts = useMemo(() => {
        const counts: Record<string, number> = {}
        for (const part of parts) {
            const steps = part.id.split('-')
            steps.forEach((_, index) => {
                const id = steps.slice(0, index + 1).join('-')
                counts[id] = (counts[id] ?? 0) + 1
            })
        }
        return counts
    }, [parts])

    const value = useMemo<CodeLink>(() => ({
        hover,
        pick,
        spot: hover ?? pick,
        counts,
        setHover,
        endHover,
        tap,
        pickByCaret,
        setParts,
    }), [hover, pick, counts, setHover, endHover, tap, pickByCaret, setParts])

    return <CodeLinkContext.Provider value={value}>{children}</CodeLinkContext.Provider>
}

export default CodeLinkContext
