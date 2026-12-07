import React, { useEffect, useRef } from 'react'

type CodePanelProps = {
    code: string
    highlight: [number, number] | null
}

const CodePanel: React.FC<CodePanelProps> = ({ code, highlight }) => {
    const markRef = useRef<HTMLElement>(null)
    const lineCount = code.split('\n').length

    useEffect(() => {
        markRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
    }, [highlight])

    const renderCode = () => {
        if (!highlight) return code
        const [start, end] = highlight
        return (
            <>
                {code.slice(0, start)}
                <mark
                    ref={markRef}
                    className='rounded bg-amber-200 px-0.5 -mx-0.5 text-slate-900 ring-2 ring-amber-300 transition-all'
                >
                    {code.slice(start, end)}
                </mark>
                {code.slice(end)}
            </>
        )
    }

    return (
        <section aria-label='Code' className='flex h-full min-h-0 flex-col rounded-xl border border-slate-200 bg-white'>
            <h2 className='border-b border-slate-100 px-4 py-2 text-sm font-medium text-slate-500'>Code</h2>
            <div className='flex min-h-0 flex-1 overflow-auto py-3 font-mono text-base leading-8 lg:text-xl lg:leading-10'>
                <div aria-hidden='true' className='select-none px-3 text-right text-slate-300'>
                    {Array.from({ length: lineCount }, (_, index) => (
                        <div key={index}>{index + 1}</div>
                    ))}
                </div>
                <pre className='flex-1 whitespace-pre pr-4 text-slate-800'>{renderCode()}</pre>
            </div>
        </section>
    )
}

export default CodePanel
