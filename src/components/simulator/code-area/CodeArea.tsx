import React, { useRef } from 'react'
import * as ESTree from 'estree'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import CodeView from '@/components/code-view/CodeView'
import { cn } from '@/lib/utils'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'

type ShownCode = {
    code: string
    program: ESTree.Program
}

// The parser says where it stopped, as "line:column: message". Beginners get the line only.
const toFriendlyError = (error: string) => {
    const firstLine = error.split('\n')[0]
    const match = firstLine.match(/^(\d+):\d+:\s*(.*)$/)
    return match ? `Line ${match[1]}: ${match[2]}` : firstLine
}

// The right side of code mode: the code as parts. Hover a part to see what it is called;
// the cheat sheet below opens at the same entry. While the code has a mistake, the last code
// that worked stays on screen, faded, under a note that says where the mistake is.
const CodeArea: React.FC = () => {
    const { astOfCode, astError, files, activeFile, codeAreaRef } = useSimulatorStore()
    const code = files[activeFile] ?? ''
    const lastShownRef = useRef<ShownCode | null>(null)

    if (astOfCode && !astError && 'type' in astOfCode && astOfCode.type === 'Program') {
        lastShownRef.current = { code, program: astOfCode as ESTree.Program }
    }
    const shown = lastShownRef.current
    const isEmpty = !astError && code.trim() === ''

    return (
        <div className='h-full w-full overflow-auto bg-white'>
            {astError && (
                <p role='alert' className='sticky left-0 top-0 z-20 border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-700'>
                    {toFriendlyError(astError)}
                </p>
            )}
            <div ref={codeAreaRef} className={cn('min-w-fit px-4 pb-6 pt-7 transition-opacity', astError && 'opacity-40')}>
                {isEmpty && <p className='font-sans text-sm text-slate-400'>Write some code on the left to see its parts here.</p>}
                {!isEmpty && shown && <CodeView code={shown.code} node={shown.program} />}
            </div>
        </div>
    )
}

export default CodeArea
