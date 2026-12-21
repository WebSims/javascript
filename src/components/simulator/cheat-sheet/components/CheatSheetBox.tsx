import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'

import { useCodeLink } from '@/hooks/useCodeLink'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isUnder } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import { isMotionReduced } from '@/components/stage/motion'
import CheatSheetItems from './CheatSheetItems'
import { SheetEntry } from '../sheet'

interface CheatSheetBoxProps {
    // one group of the cheat sheet, like Statements
    group: SheetEntry
}

// The room an entry keeps from the top and the bottom of the list before the list moves.
const SCROLL_MARGIN = 12

// The entries of one group, in a list that scrolls on its own. A marker glides to the entry
// that explains the part under the mouse. When that entry is out of sight, the list brings it
// to the middle; the page itself never moves.
const CheatSheetBox: React.FC<CheatSheetBoxProps> = ({ group }) => {
    const { spot } = useCodeLink()
    const scrollRef = useRef<HTMLDivElement>(null)
    const listRef = useRef<HTMLDivElement>(null)
    const [marker, setMarker] = useState<Box | null>(null)
    // counts up when the list changes size, so the marker is measured again
    const [resizes, setResizes] = useState(0)
    const spotId = spot?.id && isUnder(spot.id, group.id) && spot.id !== group.id ? spot.id : null
    const isFromSheet = spot?.from === 'sheet'

    useEffect(() => {
        const list = listRef.current
        if (!list || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(() => setResizes(count => count + 1))
        observer.observe(list)
        return () => observer.disconnect()
    }, [])

    useLayoutEffect(() => {
        const list = listRef.current
        const row = spotId && list ? list.querySelector<HTMLElement>(`[data-entry="${spotId}"]`) : null
        if (!list || !row) {
            setMarker(null)
            return
        }
        const rect = row.getBoundingClientRect()
        const origin = list.getBoundingClientRect()
        setMarker({ left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height })
    }, [spotId, resizes])

    // An entry the learner points at is in sight already; one called up from the code may not be.
    useEffect(() => {
        const scroll = scrollRef.current
        const row = spotId && !isFromSheet && scroll ? scroll.querySelector<HTMLElement>(`[data-entry="${spotId}"]`) : null
        if (!scroll || !row) return
        const rect = row.getBoundingClientRect()
        const view = scroll.getBoundingClientRect()
        if (rect.top >= view.top + SCROLL_MARGIN && rect.bottom <= view.bottom - SCROLL_MARGIN) return
        const middle = scroll.scrollTop + rect.top - view.top - (view.height - rect.height) / 2
        const scrollTop = Math.max(0, Math.min(middle, scroll.scrollHeight - scroll.clientHeight))
        const tween = gsap.to(scroll, { scrollTop, duration: isMotionReduced() ? 0 : 0.45, ease: 'power2.out', overwrite: true })
        return () => {
            tween.kill()
        }
    }, [spotId, isFromSheet])

    if (group.items.length === 0) return null

    return (
        <div ref={scrollRef} className="@container h-full overflow-y-auto px-1.5 pb-3 pt-0.5">
            {group.about && <p className="px-2 pb-1.5 text-xs leading-4 text-slate-600">{group.about}</p>}
            <div ref={listRef} className="relative">
                <GlideBox box={marker} className={`rounded-md transition-colors duration-200 ${getTone(group.id).marker}`} />
                <CheatSheetItems items={group.items} />
            </div>
        </div>
    )
}

export default CheatSheetBox
