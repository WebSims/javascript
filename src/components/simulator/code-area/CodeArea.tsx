import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import * as ESTree from 'estree'
import { MousePointerClickIcon, XIcon } from 'lucide-react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useResponsive } from '@/hooks/useResponsive'
import CodeView from '@/components/code-view/CodeView'
import { PartInfo, findPartAt, isUnder, readMarked, readPart } from '@/components/code-view/marks'
import { RangedNode } from '@/components/code-view/source'
import StartChoices from '@/components/simulator/start/StartChoices'
import { cn } from '@/lib/utils'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'

type ShownCode = {
    code: string
    program: ESTree.Program
}

// The parser says where it stopped, as "line:column: message" or "message (line:column)".
// Beginners get the line only.
const toFriendlyError = (error: string) => {
    const firstLine = error.split('\n')[0]
    const before = firstLine.match(/^(\d+):\d+:\s*(.*)$/)
    if (before) return `Line ${before[1]}: ${before[2]}`
    const after = firstLine.match(/^(.*?)\s*\((\d+):\d+\)$/)
    return after ? `Line ${after[2]}: ${after[1]}` : firstLine
}

// The right side of code mode: the code as parts. Hover a part to see what it is called; the
// cheat sheet below goes to the same entry and the editor marks the same code. A click keeps
// the part picked. Pointing at a cheat sheet entry washes every part of that kind with color.
// While the code has a mistake, the last code that worked stays on screen, faded, under a note
// that says where the mistake is.
const CodeArea: React.FC = () => {
    const { astOfCode, astError, files, activeFile, codeAreaRef } = useSimulatorStore()
    const { isDesktop } = useResponsive()
    const { spot, pick, parts, caret, setHover, setPick, togglePick, pickByCaret, setParts } = useCodeLink()
    const code = files[activeFile] ?? ''
    // the last code that had no mistake
    const [shown, setShown] = useState<ShownCode | null>(null)

    if (astOfCode && shown?.program !== astOfCode) {
        setShown({ code, program: astOfCode })
    }
    const isEmpty = !astError && code.trim() === ''
    const shownCode = !isEmpty && shown ? shown.code : ''

    // Tell the cheat sheet and the editor which parts are on screen.
    useLayoutEffect(() => {
        const frame = codeAreaRef.current
        setParts(frame && shownCode ? readMarked(frame) : [], shownCode)
    }, [shownCode, codeAreaRef, setParts])

    // The part the caret of the editor stands in is picked. Outside every part, and while the
    // code has a mistake, the caret picks nothing.
    useEffect(() => {
        const frame = codeAreaRef.current
        const element = frame && caret && shownCode && !astError ? findPartAt(frame, caret) : null
        const part = element && readPart(element)
        pickByCaret(part && part.type !== 'Program' ? part : null)
    }, [caret, shownCode, astError, codeAreaRef, pickByCaret])

    const marked = useMemo(() => {
        if (spot?.from !== 'sheet') return []
        return parts.filter(part => isUnder(part.id, spot.id))
    }, [spot, parts])

    // the part kept with a click or by the caret; not while the code on screen is out of date
    const picked = pick && pick.from !== 'sheet' && !astError ? pick : null

    const handleHover = (part: PartInfo | null) => setHover(part && part.type !== 'Program' ? { ...part, from: 'code' } : null)

    const handlePick = (_node: RangedNode, part: PartInfo) => {
        if (part.type === 'Program') setPick(null)
        else togglePick({ ...part, from: 'code' })
    }

    // A click beside the code lets go of the pick.
    const handleBlankClick = (event: React.MouseEvent) => {
        if (event.target === event.currentTarget) setPick(null)
    }

    return (
        <div className='flex h-full w-full flex-col bg-white'>
            <div className={cn('h-9 flex-none items-center justify-between gap-3 border-b border-slate-100 px-4 text-sm', isDesktop ? 'flex' : 'hidden')}>
                <h2 className='font-medium text-slate-700'>Parts of the code</h2>
                {picked ? (
                    <button
                        type='button'
                        onClick={() => setPick(null)}
                        title='Let go (Esc)'
                        className='flex min-w-0 items-center gap-1 rounded-md py-0.5 pl-2 pr-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-700 animate-in fade-in duration-200'
                    >
                        <span className='truncate'>Let go of the kept part</span>
                        <XIcon aria-hidden='true' className='h-3.5 w-3.5 flex-none' />
                    </button>
                ) : (
                    <p className='flex min-w-0 items-center gap-1.5 text-xs text-slate-500'>
                        <MousePointerClickIcon aria-hidden='true' className='h-3.5 w-3.5 flex-none' />
                        <span className='truncate'>Point at a part to see its name. Click to keep it.</span>
                    </p>
                )}
            </div>
            <div role='region' aria-label='Parts of the code' tabIndex={0} className='min-h-0 w-full flex-1 overflow-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600'>
                {astError && (
                    <p role='alert' className='sticky left-0 top-0 z-20 border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-700 animate-in fade-in slide-in-from-top-2 duration-200'>
                        {toFriendlyError(astError)}
                    </p>
                )}
                <div ref={codeAreaRef} className={cn('min-h-full min-w-fit px-4 pb-6 pt-7 transition-opacity', astError && 'opacity-40')} onClick={handleBlankClick}>
                    {isEmpty && (
                        <div className='flex max-w-md flex-col gap-4 font-sans'>
                            <div>
                                <h2 className='text-base font-semibold text-slate-900'>No code yet</h2>
                                <p className='mt-1 text-sm text-slate-600'>
                                    {isDesktop ? 'Type some code in the editor on the left' : 'Type some code in the Editor tab'} and its parts show up here. Or start from code that is ready:
                                </p>
                            </div>
                            <StartChoices />
                        </div>
                    )}
                    {!isEmpty && shown && (
                        <CodeView
                            code={shown.code}
                            node={shown.program}
                            picked={picked}
                            isPickedNamed
                            marked={marked}
                            onHover={handleHover}
                            onPick={handlePick}
                        />
                    )}
                </div>
            </div>
        </div>
    )
}

export default CodeArea
