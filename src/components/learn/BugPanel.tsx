import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useHotkeys } from 'react-hotkeys-hook'
import { LightbulbIcon, PauseIcon, PlayIcon, WrenchIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { BLUE, BUTTON, GREEN } from '@/components/learn/buttons'
import ChoiceExercise from '@/components/learn/ChoiceExercise'
import LineExercise from '@/components/learn/LineExercise'
import NextStep from '@/components/learn/NextStep'
import RichText from '@/components/learn/RichText'
import SolvedNote from '@/components/learn/SolvedNote'
import { BugRun } from '@/containers/learn/useBugRun'
import { HUNT_LINE, getFixVerdict, getMissLine } from '@/lessons/lines'
import { XP } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'
import { isOnControl } from '@/lib/keyboard'
import { getPathPlace } from '@/lessons/path'

type BugPanelProps = {
    run: BugRun
    // the number of the unit the bug hunt closes
    unitNumber: number
    // on a narrow screen the panel is a low card between the canvas and the player
    isCompact: boolean
    // says what the bug hunt said last once more
    onReplay: () => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

// A bug hunt beside the canvas: a program that does not do what it should. The learner watches
// it run, taps the line that is wrong, and picks the line that fixes it. The engine runs the
// fixed program and says whether it does the job now.
const BugPanel: React.FC<BugPanelProps> = ({ run, unitNumber, isCompact, onReplay }) => {
    const { bug, phase, tryState, triedFix } = run
    const label = `Unit ${unitNumber} bug hunt`
    const isChecking = triedFix !== null && tryState.status === 'checking'

    const bodyRef = useRef<HTMLDivElement>(null)

    // What is new is read from the top: the next thing to do, or how a fix went.
    useEffect(() => {
        bodyRef.current?.scrollTo({ top: 0 })
    }, [phase, triedFix, tryState.status])

    const proceed = () => {
        if (phase === 'hunt') {
            if (run.pickedLine === undefined) run.play()
            else run.checkLine()
        } else if (phase === 'fix') run.tryFix()
    }

    // Enter or Space presses the big button. The exercises take the number keys themselves.
    useHotkeys('enter, space', event => {
        const isOnExercise = !!document.activeElement?.closest('[data-exercise]')
        if (isOnControl() && !(event.key === 'Enter' && isOnExercise)) return
        event.preventDefault()
        proceed()
    }, { enabled: phase !== 'solved' }, [proceed])

    const lines = (
        <div data-exercise=''>
            <LineExercise
                question={{ kind: 'line', ask: '', why: '' }}
                pick={run.pickedLine}
                isOpen={phase === 'hunt'}
                isCompact={isCompact}
                lines={run.lines}
                nowLine={-1}
                truth={bug.line}
                onPick={run.pickLine}
            />
        </div>
    )

    const huntNote = (
        <p role='status' className={cn('text-sm leading-relaxed', run.missedLine === null ? 'text-slate-500' : 'text-rose-700')}>
            {run.missedLine === null ? HUNT_LINE : getMissLine(run.missedLine)}
        </p>
    )

    const found = <p className='rounded-xl bg-emerald-50 px-3 py-2 text-sm leading-relaxed text-emerald-950'><RichText text={bug.found} /></p>

    const fixes = phase !== 'hunt' && (
        <div data-exercise=''>
            <p className='mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-700'>
                <WrenchIcon aria-hidden='true' className='size-4' />
                Pick the line that fixes it
            </p>
            <ChoiceExercise
                question={{ kind: 'choice', ask: '', why: '', choices: run.fixes, answer: bug.fix }}
                pick={phase === 'solved' ? triedFix ?? undefined : run.pickedFix}
                isOpen={phase === 'fix'}
                isCompact={isCompact}
                isStacked
                onPick={run.pickFix}
            />
        </div>
    )

    // how the fix that was tried last did, while the hunt for the right one goes on
    const verdict = phase === 'fix' && triedFix !== null && (
        <div role='status' className='text-sm leading-relaxed'>
            {tryState.status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running the program with your fix…</span>}
            {tryState.status === 'broken' && <span className='text-rose-700'>{tryState.message}</span>}
            {tryState.status === 'not-yet' && <span className='text-rose-700'><RichText text={getFixVerdict(triedFix, tryState)} /></span>}
        </div>
    )

    const hint = run.isHintShown && phase !== 'solved' && (
        <p className='rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800'><RichText text={bug.hint} /></p>
    )

    const helpLinks = phase !== 'solved' && (
        <div className='flex flex-wrap gap-x-4 gap-y-1'>
            {!run.isHintShown
                ? <button type='button' onClick={run.showHint} className={LINK}><LightbulbIcon aria-hidden='true' className='size-3.5' />Give me a hint</button>
                : <button type='button' onClick={run.reveal} className={LINK}>{phase === 'hunt' ? 'Show me the line' : 'Show me the fix'}</button>}
        </div>
    )

    const solved = phase === 'solved' && <SolvedNote xp={run.wasSolved ? 0 : XP.bug} learned={bug.learned} />

    const getButton = () => {
        if (phase === 'solved') {
            return (
                <NextStep after={bug.id} className={cn(BUTTON, GREEN)} />
            )
        }
        if (phase === 'fix') {
            return (
                <Button onClick={proceed} disabled={run.pickedFix === undefined || isChecking} className={cn(BUTTON, BLUE, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>
                    <WrenchIcon aria-hidden='true' />
                    Try this fix
                </Button>
            )
        }
        if (run.pickedLine !== undefined) return <Button onClick={proceed} className={cn(BUTTON, BLUE)}>This line has the bug</Button>
        return (
            <Button onClick={proceed} className={cn(BUTTON, BLUE)}>
                {run.isPlaying ? <PauseIcon aria-hidden='true' fill='currentColor' /> : <PlayIcon aria-hidden='true' fill='currentColor' />}
                {run.isPlaying ? 'Pause' : 'Watch it run'}
            </Button>
        )
    }

    const story = <p className={cn('font-medium text-slate-900', isCompact ? 'text-sm leading-snug' : 'text-[15px] leading-relaxed')}><RichText text={bug.story} /></p>

    if (isCompact) {
        // On a small phone the hunt has two looks. While the program plays, the card is low and
        // the canvas has the room. While the learner looks for the line, the card may take more,
        // so the story, every line and the button show together.
        const isWatching = phase === 'hunt' && run.isPlaying
        const isHunting = phase === 'hunt' && !run.isPlaying
        return (
            <section aria-label={`${label}: ${bug.title}`} className={cn('flex shrink-0 flex-col border-t border-slate-200 bg-white', isHunting ? 'max-h-[72dvh]' : 'max-h-[56dvh]')}>
                <div className='flex items-center gap-1 pl-1 pr-3 pt-1'>
                    <Link to={getPathPlace(bug.id)} aria-label='Leave the bug hunt: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    <p className='min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-rose-700'>{label}: <span className='text-slate-700'>{bug.title}</span></p>
                    {/* Hear the bug hunt: the first press turns the voice on, the next ones say the line again. */}
                    <VoiceButton look='bubble' onReplay={onReplay} />
                </div>
                <div ref={bodyRef} className='min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2 pt-1'>
                    {/* One thing at a time: the lines to hunt in, then the fixes, then how it went. */}
                    {isWatching && story}
                    {isHunting && <>{story}{lines}{huntNote}</>}
                    {phase === 'fix' && <>{verdict || found}{fixes}</>}
                    {solved}
                    {!isWatching && hint}
                    {!isWatching && helpLinks}
                </div>
                <div className='px-3 pb-2'>{getButton()}</div>
            </section>
        )
    }

    return (
        <section aria-label={`${label}: ${bug.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='flex items-start gap-3 border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='min-w-0 flex-1'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-rose-700'>{label}</p>
                    <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{bug.title}</h1>
                </div>
                <VoiceButton look='bubble' onReplay={onReplay} />
            </header>
            <div ref={bodyRef} className='min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5'>
                {story}
                {lines}
                {phase === 'hunt' && huntNote}
                {phase !== 'hunt' && found}
                {fixes}
                {verdict}
                {hint}
                {helpLinks}
            </div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {solved}
                {getButton()}
            </footer>
        </section>
    )
}

export default BugPanel
