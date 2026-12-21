import React from 'react'
import { Hourglass } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Limit } from '@/core/simulator'

const LIMIT_HEADINGS: Record<Limit, string> = {
    steps: 'This program ran for too long',
    memory: 'This program needs too much memory',
    depth: 'This program calls too deep',
}

type StageNoticeProps = {
    message: string
    isSyntaxError: boolean
    // the limit the run was stopped at, if that is why there is nothing to show
    limit: Limit | null
    // more to say or to do, under the message
    children?: React.ReactNode
}

// What the canvas says in place of a run it can't show. A run that went over a limit was stopped
// on purpose: that is no fault, and says so.
const StageNotice: React.FC<StageNoticeProps> = ({ message, isSyntaxError, limit, children }) => {
    const heading = isSyntaxError ? 'This code has a syntax error' : limit ? LIMIT_HEADINGS[limit] : "This code can't run in the simulator yet"

    return (
        <div className='flex h-full items-center justify-center p-4 sm:p-6'>
            <div role='alert' className={cn('max-w-lg rounded-xl border p-5 text-slate-800 sm:p-6', limit ? 'border-amber-200 bg-amber-50' : 'border-red-200 bg-red-50')}>
                <h2 className='mb-2 flex items-center gap-2 text-lg font-semibold'>
                    {limit && <Hourglass aria-hidden='true' className='h-5 w-5 shrink-0 text-amber-600' />}
                    {heading}
                </h2>
                <p className={cn('wrap-anywhere', limit ? 'text-slate-700' : 'font-mono text-sm text-red-700')}>{message}</p>
                {children}
            </div>
        </div>
    )
}

export default StageNotice
