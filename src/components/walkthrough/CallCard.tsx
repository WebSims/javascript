import React from 'react'
import { cn } from '@/lib/utils'
import { WalkFrame } from '@/core/walkthrough'

type CallCardProps = {
    frame: WalkFrame
}

const STATUS_STYLES: Record<WalkFrame['status'], string> = {
    running: 'border-blue-500 bg-white shadow-md',
    waiting: 'border-slate-200 bg-slate-50',
    done: 'border-emerald-500 bg-emerald-50 shadow-md',
}

const highlightWaitingCall = (line: string, waitingFor?: string) => {
    if (!waitingFor) return line
    const index = line.indexOf(waitingFor)
    if (index === -1) return line
    return (
        <>
            {line.slice(0, index)}
            <span className='rounded bg-amber-100 px-1 text-amber-900 ring-1 ring-amber-300'>{waitingFor}</span>
            {line.slice(index + waitingFor.length)}
        </>
    )
}

const isWordChar = (char: string | undefined) => !!char && /[\w."]/.test(char)

// Marks the part of the newest line that changed in this step.
const highlightChange = (line: string, previous?: string) => {
    if (!previous || previous === line) return line
    let start = 0
    while (start < line.length && start < previous.length && line[start] === previous[start]) start++
    let end = 0
    while (
        end < line.length - start &&
        end < previous.length - start &&
        line[line.length - 1 - end] === previous[previous.length - 1 - end]
    ) end++
    let changedEnd = line.length - end
    while (start > 0 && isWordChar(line[start - 1])) start--
    while (changedEnd < line.length && isWordChar(line[changedEnd])) changedEnd++
    if (changedEnd <= start) return line
    return (
        <>
            {line.slice(0, start)}
            <span className='rounded bg-amber-200 px-0.5'>{line.slice(start, changedEnd)}</span>
            {line.slice(changedEnd)}
        </>
    )
}

const getVisibleLines = (lines: string[]) => {
    if (lines.length <= 3) return lines
    return [lines[0], lines[lines.length - 2], lines[lines.length - 1]]
}

const StatusBadge: React.FC<{ frame: WalkFrame }> = ({ frame }) => {
    if (frame.status === 'done' && frame.id === 0) {
        return <span className='rounded-full bg-emerald-600 px-3 py-1 text-sm font-medium text-white'>finished</span>
    }
    if (frame.status === 'done') {
        return (
            <span className='rounded-full bg-emerald-600 px-3 py-1 text-sm font-medium text-white'>
                gives back <span className='font-mono'>{frame.result}</span>
            </span>
        )
    }
    if (frame.status === 'waiting') {
        return (
            <span className='rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900'>
                waiting for <span className='font-mono'>{frame.waitingFor}</span>
            </span>
        )
    }
    return <span className='rounded-full bg-blue-600 px-3 py-1 text-sm font-medium text-white'>working</span>
}

const CallCard: React.FC<CallCardProps> = ({ frame }) => {
    const values = frame.variables.filter(variable => !variable.isFunction)
    const functions = frame.variables.filter(variable => variable.isFunction)
    const isActive = frame.status !== 'waiting'
    const visibleLines = isActive ? getVisibleLines(frame.lines) : frame.lines.slice(-1)

    return (
        <article
            aria-label={`${frame.title}, ${frame.status}`}
            className={cn('rounded-xl border-2 px-4 py-3 transition-all duration-300 animate-in fade-in slide-in-from-top-2', STATUS_STYLES[frame.status])}
        >
            <header className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                <h3 className={cn('text-lg font-semibold', frame.id === 0 ? 'text-slate-700' : 'font-mono text-slate-900')}>
                    {frame.title}
                </h3>
                {values.map(variable => (
                    <div key={variable.name} className='flex items-center gap-2'>
                        <span className='font-mono text-sm text-slate-500'>{variable.name}</span>
                        <span
                            className={cn(
                                'min-w-10 rounded-md border-2 px-2 text-center font-mono text-lg transition-colors',
                                variable.changed ? 'border-amber-400 bg-amber-100' : 'border-slate-300 bg-white',
                                variable.isEmpty && 'border-dashed text-base text-slate-400'
                            )}
                            aria-label={`${variable.name} is ${variable.isEmpty ? 'empty' : variable.value}`}
                        >
                            {variable.isEmpty ? 'empty' : variable.value}
                        </span>
                    </div>
                ))}
                {functions.map(variable => (
                    <div key={variable.name} className='flex items-center gap-2'>
                        <span className='font-mono text-sm text-slate-500'>{variable.name}</span>
                        <span className='rounded-md bg-slate-100 px-2 py-0.5 text-sm text-slate-500'>function</span>
                    </div>
                ))}
                <div className='ml-auto'>
                    <StatusBadge frame={frame} />
                </div>
            </header>

            {visibleLines.length > 0 && (
                <div className='mt-2 space-y-0.5 font-mono'>
                    {visibleLines.map((line, index) => {
                        const isLast = index === visibleLines.length - 1
                        return (
                            <div
                                key={`${index}-${line}`}
                                className={cn(
                                    'whitespace-pre-wrap break-words',
                                    isLast && isActive ? 'text-lg font-semibold text-slate-900' : 'text-base text-slate-400'
                                )}
                            >
                                {index > 0 && <span className='mr-2 text-slate-300'>=</span>}
                                {isLast && frame.status === 'waiting' && highlightWaitingCall(line, frame.waitingFor)}
                                {isLast && isActive && highlightChange(line, frame.lines[frame.lines.length - 2])}
                                {!isLast && line}
                            </div>
                        )
                    })}
                </div>
            )}
        </article>
    )
}

export default CallCard
