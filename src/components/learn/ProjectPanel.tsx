import React, { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router'
import { ArrowLeftIcon, CircleCheckIcon, CircleDashedIcon, CircleDotIcon, LightbulbIcon, LockIcon, PlayIcon, RotateCcwIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { BLUE, BUTTON, GREEN } from '@/components/learn/buttons'
import NextStep from '@/components/learn/NextStep'
import RichText from '@/components/learn/RichText'
import SolvedNote from '@/components/learn/SolvedNote'
import { ProjectRun } from '@/containers/learn/useProjectRun'
import { XP } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'
import { getPathPlace } from '@/lessons/path'

type ProjectPanelProps = {
    run: ProjectRun
    // the number of the unit the project closes
    unitNumber: number
    // 'side': beside the canvas, on a wide screen. A narrow screen shows one thing at a time:
    // 'write' is the whole screen for the code, 'watch' is a low card under the canvas.
    view: 'side' | 'write' | 'watch'
    // runs the program as it is written now
    onCheck: () => void
    // 'watch': back to the code
    onWrite?: () => void
    // says what the project said last once more
    onReplay: () => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'
const CODE = 'font-code text-[13px] leading-6 [font-variant-ligatures:none]'
const INDENT = '  '

// What a key does in the code box, beyond typing its letter: Tab moves the line in, and Enter
// starts the new line as far in as the one above, one step further after a `{`. Returns the new
// text and where the caret goes, or null when the key is left to the browser.
const typeKey = (key: string, text: string, from: number, to: number): { text: string, caret: number } | null => {
    if (key === 'Tab') return { text: text.slice(0, from) + INDENT + text.slice(to), caret: from + INDENT.length }
    if (key !== 'Enter') return null
    const line = text.slice(text.lastIndexOf('\n', from - 1) + 1, from)
    const lead = (/^\s*/.exec(line)?.[0] ?? '') + (line.trimEnd().endsWith('{') ? INDENT : '')
    return { text: `${text.slice(0, from)}\n${lead}${text.slice(to)}`, caret: from + 1 + lead.length }
}

// A project beside the canvas: a few given lines, a list of jobs, and a box where the learner
// writes the rest of the program. The engine runs it and ticks the jobs it does.
const ProjectPanel: React.FC<ProjectPanelProps> = ({ run, unitNumber, view, onCheck, onWrite, onReplay }) => {
    const { project, written, status, jobs, nextJob, verdict } = run
    const editorId = useId()
    const editorRef = useRef<HTMLTextAreaElement>(null)
    const caretRef = useRef<number | null>(null)
    const isSolved = status === 'solved'
    const isWrong = status === 'broken' || status === 'not-yet'
    const label = `Unit ${unitNumber} project`
    const job = project.jobs[nextJob]

    // After Tab or Enter the text is set by the page: the caret goes where typing left it.
    useEffect(() => {
        if (caretRef.current === null) return
        editorRef.current?.setSelectionRange(caretRef.current, caretRef.current)
        caretRef.current = null
    }, [written])

    // Help that was asked for may open below what shows: it is brought into view.
    const helpRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (run.help !== 'none') helpRef.current?.scrollIntoView({ block: 'nearest' })
    }, [run.help])

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            onCheck()
            return
        }
        // Tab leaves the box when Shift is held, so the keyboard is never caught in it.
        if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return
        const typed = typeKey(event.key, written, event.currentTarget.selectionStart, event.currentTarget.selectionEnd)
        if (!typed) return
        event.preventDefault()
        caretRef.current = typed.caret
        run.write(typed.text)
    }

    // On a narrow screen the code needs the room: only the next job is shown in full.
    const isShort = view !== 'side'
    const jobList = (
        <ol aria-label='The jobs of your program' className='space-y-1.5'>
            {project.jobs.map((item, index) => {
                const state = jobs[index] ?? 'open'
                const isNext = index === nextJob && !isSolved
                const Icon = state === 'done' ? CircleCheckIcon : state === 'half' ? CircleDotIcon : CircleDashedIcon
                return (
                    <li
                        key={item.variable}
                        aria-current={isNext ? 'step' : undefined}
                        className={cn(
                            'flex gap-2 rounded-xl border-2 px-2.5 text-sm leading-relaxed',
                            isShort && !isNext ? 'py-1' : 'py-2',
                            state === 'done' ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : isNext ? 'border-blue-300 bg-blue-50 text-slate-900' : 'border-slate-200 bg-white text-slate-500',
                        )}
                    >
                        <Icon aria-hidden='true' className={cn('mt-0.5 size-4 shrink-0', state === 'done' ? 'text-emerald-600' : state === 'half' ? 'text-amber-500' : isNext ? 'text-blue-600' : 'text-slate-400')} />
                        <span className={cn('min-w-0', isShort && !isNext && 'truncate')}>
                            <span className='sr-only'>{state === 'done' ? 'Done: ' : state === 'half' ? 'Half done: ' : isNext ? 'Next: ' : ''}</span>
                            <RichText text={item.say} />
                        </span>
                    </li>
                )
            })}
        </ol>
    )

    // The next job only, for the low card under the canvas.
    const jobLine = job && !isSolved && (
        <p className='text-sm leading-snug text-slate-700'>
            <span className='font-semibold text-slate-900'>Job {nextJob + 1} of {project.jobs.length}: </span>
            <RichText text={job.say} />
        </p>
    )

    const editor = (
        <div className={cn('overflow-hidden rounded-xl border-2 bg-slate-900', isSolved ? 'border-emerald-500' : isWrong ? 'border-rose-400' : 'border-slate-700 focus-within:border-blue-500')}>
            <div className='flex items-start gap-2 border-b border-slate-700 bg-slate-800/70 px-3 py-1.5'>
                {/* A line that is wider than the card goes on below, set in: no part of a given line may be hidden. */}
                <pre aria-label='The lines your program starts with' className={cn(CODE, 'min-w-0 flex-1 text-slate-300')}>
                    {project.given.replace(/\n$/, '').split('\n').map((line, index) => (
                        <span key={index} className='block whitespace-pre-wrap pl-[2ch] -indent-[2ch] wrap-anywhere'>{line}</span>
                    ))}
                </pre>
                <LockIcon aria-label='These lines are given' className='mt-1 size-3.5 shrink-0 text-slate-500' />
            </div>
            <label htmlFor={editorId} className='sr-only'>Your code. It runs below the given lines.</label>
            <textarea
                ref={editorRef}
                id={editorId}
                value={written}
                onChange={event => run.write(event.target.value)}
                onKeyDown={handleKeyDown}
                rows={Math.max(5, written.split('\n').length + 1)}
                placeholder='Write your code here'
                spellCheck={false}
                autoCapitalize='off'
                autoCorrect='off'
                autoComplete='off'
                wrap='off'
                // On a touch screen the letters are 16 pixels: an iPhone zooms into a box with smaller ones.
                className={cn(CODE, 'block w-full resize-none overflow-x-auto bg-transparent px-3 py-2 text-slate-50 caret-amber-300 outline-none placeholder:text-slate-500 pointer-coarse:text-base pointer-coarse:leading-7')}
            />
        </div>
    )

    const note = (
        <div role='status' className='text-sm leading-relaxed'>
            {status === 'writing' && !run.hasRun && <span className='text-slate-500'>Write the code for job 1 and run it. Then go on with the next job.</span>}
            {status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running your program…</span>}
            {isWrong && <span className={status === 'broken' ? 'text-rose-700' : 'text-slate-700'}><RichText text={verdict} /></span>}
        </div>
    )

    const help = !isSolved && job && run.help !== 'none' && (
        <div ref={helpRef} className='rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800'>
            <RichText text={job.hint} />
            {run.help === 'how' && (
                <>
                    <p className='mt-2 text-xs font-semibold uppercase tracking-wide text-amber-800'>Your code can look like this now</p>
                    <pre className={cn(CODE, 'mt-1 overflow-x-auto whitespace-pre rounded-lg bg-slate-900 px-3 py-2 text-slate-50')}>{job.how}</pre>
                </>
            )}
        </div>
    )

    const helpLinks = !isSolved && (
        <div className='flex flex-wrap gap-x-4 gap-y-1'>
            {run.help !== 'how'
                ? <button type='button' onClick={run.moreHelp} className={LINK}><LightbulbIcon aria-hidden='true' className='size-3.5' />{run.help === 'none' ? `Give me a hint for job ${nextJob + 1}` : 'Show me how'}</button>
                : <button type='button' onClick={run.solve} className={LINK}>Write the whole program for me</button>}
            {written !== '' && <button type='button' onClick={run.startOver} className={LINK}><RotateCcwIcon aria-hidden='true' className='size-3.5' />Start over</button>}
        </div>
    )

    const solved = isSolved && <SolvedNote xp={run.wasSolved ? 0 : XP.project} learned={project.learned} />

    const button = isSolved ? (
        <NextStep after={project.id} className={cn(BUTTON, GREEN)} />
    ) : (
        <Button onClick={onCheck} disabled={status === 'checking' || written.trim() === ''} className={cn(BUTTON, BLUE, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>
            <PlayIcon aria-hidden='true' fill='currentColor' />
            {isWrong ? 'Run it again' : 'Run my program'}
        </Button>
    )

    if (view !== 'side') {
        const isWatching = view === 'watch'
        return (
            <section aria-label={`${label}: ${project.title}`} className={cn('flex flex-col bg-white', isWatching ? 'max-h-[56dvh] shrink-0 border-t border-slate-200' : 'h-full')}>
                <div className='flex items-center gap-1 pl-1 pr-3 pt-1'>
                    <Link to={getPathPlace(project.id)} aria-label='Leave the project: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    <p className='min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-violet-700'>{label}: <span className='text-slate-700'>{project.title}</span></p>
                    {/* Hear the project: the first press turns the voice on, the next ones say the line again. */}
                    <VoiceButton look='bubble' onReplay={onReplay} />
                </div>
                {isWatching ? (
                    // The canvas plays the program: the card says how it went, and what is next.
                    <>
                        <div className='min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2 pt-1'>
                            {solved || note}
                            {status === 'not-yet' && jobLine}
                        </div>
                        <div className='px-3 pb-2'>
                            {isSolved ? button : (
                                <Button onClick={onWrite} disabled={status === 'checking'} className={cn(BUTTON, BLUE)}>
                                    <ArrowLeftIcon aria-hidden='true' />
                                    Back to my code
                                </Button>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <div className='min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-2 pt-1'>
                            <p className='text-sm font-medium leading-snug text-slate-900'><RichText text={project.task} /></p>
                            {jobList}
                            {/* How the last run went is read before the code is changed. */}
                            {status !== 'writing' && (solved || note)}
                            {editor}
                            {status === 'writing' && note}
                            {help}
                            {helpLinks}
                        </div>
                        <div className='px-3 pb-2'>{button}</div>
                    </>
                )}
            </section>
        )
    }

    return (
        <section aria-label={`${label}: ${project.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='flex items-start gap-3 border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='min-w-0 flex-1'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-violet-700'>{label}</p>
                    <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{project.title}</h1>
                </div>
                <VoiceButton look='bubble' onReplay={onReplay} />
            </header>
            <div className='min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5'>
                <p className='text-[15px] font-medium leading-relaxed text-slate-900'><RichText text={project.task} /></p>
                {jobList}
                {editor}
                {note}
                {help}
                {helpLinks}
            </div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {solved}
                {button}
            </footer>
        </section>
    )
}

export default ProjectPanel
