import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { Marked, PartInfo, isSamePart } from '@/components/code-view/marks'
import { Range } from '@/components/code-view/source'
import { Group, getGroup } from '@/components/code-view/tones'

// Code mode shows the same program three times: as text in the editor, as parts beside it and
// as entries in the cheat sheet. This links the three. A "spot" is what the learner points at:
// one part of the code, or one cheat sheet entry and with it every part of that kind.
type Spot =
    | (PartInfo & { from: 'code' | 'editor' })
    | { from: 'sheet', id: string }

type CodeLink = {
    // under the mouse right now
    hover: Spot | null
    // where the caret of the editor stands or, on a touch screen, what was tapped last
    pick: Spot | null
    // the part whose code the editor scrolls to, new with every click
    asked: { part: PartInfo } | null
    // what everything shows: the hover or, without one, the pick
    spot: Spot | null
    // the parts on screen that count for a cheat sheet entry, and the code they were made from
    parts: Marked[]
    partsCode: string
    // how often each entry shows up in the code, entries below it included
    counts: Record<string, number>
    // the selection in the editor, as places in the code
    caret: Range | null
    // the group the cheat sheet shows where there is room for one only
    group: Group
    setHover: (spot: Spot | null) => void
    // A finger can't point, so there a tap does: the spot shows until the next tap. With a
    // mouse it does nothing, as pointing shows the spot already.
    tap: (spot: Spot | null) => void
    askEditor: (part: PartInfo) => void
    // the part the caret of the editor stands in; nothing only ends an earlier caret pick
    pickByCaret: (part: PartInfo | null) => void
    setParts: (parts: Marked[], code: string) => void
    setCaret: (caret: Range | null) => void
    setGroup: (group: Group) => void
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

type Shown = {
    parts: Marked[]
    code: string
}

const NOTHING_SHOWN: Shown = { parts: [], code: '' }

export const CodeLinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [hover, setHoverState] = useState<Spot | null>(null)
    const [pick, setPickState] = useState<Spot | null>(null)
    const [asked, setAsked] = useState<{ part: PartInfo } | null>(null)
    const [shown, setShown] = useState<Shown>(NOTHING_SHOWN)
    const [caret, setCaretState] = useState<Range | null>(null)
    const [group, setGroup] = useState<Group>('data')

    // A spot in the code brings its group of the cheat sheet to the front.
    const showGroupOf = useCallback((spot: Spot | null) => {
        const next = spot && spot.from !== 'sheet' ? getGroup(spot.id) : null
        if (next) setGroup(next)
    }, [])

    const setHover = useCallback((spot: Spot | null) => {
        setHoverState(current => (isSameSpot(current, spot) ? current : spot))
        showGroupOf(spot)
    }, [showGroupOf])

    const tap = useCallback((spot: Spot | null) => {
        if (canPoint()) return
        setPickState(current => (isSameSpot(current, spot) ? current : spot))
        showGroupOf(spot)
    }, [showGroupOf])

    const askEditor = useCallback((part: PartInfo) => setAsked({ part }), [])

    const pickByCaret = useCallback((part: PartInfo | null) => {
        const spot: Spot | null = part ? { ...part, from: 'editor' } : null
        setPickState(current => {
            if (!spot) return current?.from === 'editor' ? null : current
            return isSameSpot(current, spot) ? current : spot
        })
        showGroupOf(spot)
    }, [showGroupOf])

    const setParts = useCallback((parts: Marked[], code: string) => {
        setShown(current => (current.code === code && keyOfParts(current.parts) === keyOfParts(parts) ? current : { parts, code }))
    }, [])

    const setCaret = useCallback((next: Range | null) => {
        setCaretState(current => (current && next && current[0] === next[0] && current[1] === next[1] ? current : next))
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
        for (const part of shown.parts) {
            const steps = part.id.split('-')
            steps.forEach((_, index) => {
                const id = steps.slice(0, index + 1).join('-')
                counts[id] = (counts[id] ?? 0) + 1
            })
        }
        return counts
    }, [shown])

    const value = useMemo<CodeLink>(() => ({
        hover,
        pick,
        asked,
        spot: hover ?? pick,
        parts: shown.parts,
        partsCode: shown.code,
        counts,
        caret,
        group,
        setHover,
        tap,
        askEditor,
        pickByCaret,
        setParts,
        setCaret,
        setGroup,
    }), [hover, pick, asked, shown, counts, caret, group, setHover, tap, askEditor, pickByCaret, setParts, setCaret])

    return <CodeLinkContext.Provider value={value}>{children}</CodeLinkContext.Provider>
}

export default CodeLinkContext
