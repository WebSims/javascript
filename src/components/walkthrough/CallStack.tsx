import React from 'react'
import { WalkFrame } from '@/core/walkthrough'
import CallCard from '@/components/walkthrough/CallCard'

type CallStackProps = {
    frames: WalkFrame[]
    output: string[]
}

const CallStack: React.FC<CallStackProps> = ({ frames, output }) => {
    const newestFirst = [...frames].reverse()

    return (
        <section aria-label='Calls' className='flex h-full min-h-0 flex-col rounded-xl border border-slate-200 bg-white'>
            <div className='flex items-baseline justify-between border-b border-slate-100 px-4 py-2'>
                <h2 className='text-sm font-medium text-slate-500'>Calls</h2>
                <span className='text-xs text-slate-400'>Newest on top</span>
            </div>
            <div className='flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4'>
                {newestFirst.map(frame => (
                    <CallCard key={frame.id} frame={frame} />
                ))}
                {output.length > 0 && (
                    <div className='rounded-xl border border-slate-200 p-4'>
                        <h3 className='mb-2 text-sm font-medium text-slate-500'>Printed</h3>
                        <pre className='whitespace-pre-wrap font-mono text-base text-slate-800'>{output.join('\n')}</pre>
                    </div>
                )}
            </div>
        </section>
    )
}

export default CallStack
