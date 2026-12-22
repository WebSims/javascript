import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useHotkeys } from 'react-hotkeys-hook'
import { ArrowRightIcon, CircleCheckIcon, CircleXIcon, PauseIcon, PlayIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { BLUE, BUTTON, GREEN } from '@/components/learn/buttons'
import ChoiceExercise from '@/components/learn/ChoiceExercise'
import NextStep from '@/components/learn/NextStep'
import RichText from '@/components/learn/RichText'
import SolvedNote from '@/components/learn/SolvedNote'
import { ReadRun } from '@/containers/learn/useReadRun'
import { READ_MISSED, READ_QUESTION, READ_RIGHT, getReadLead } from '@/lessons/lines'
import { XP } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'
import { isOnControl } from '@/lib/keyboard'
import { getPathPlace } from '@/lessons/path'

type ReadPanelProps = {
    run: ReadRun
    // the number of the unit the reading belongs to
    unitNumber: number
    // on a narrow screen the panel is a low card between the canvas and the player
    isCompact: boolean
    // says what the reading said last once more
    onReplay: () => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

// A reading beside the canvas: a small program the learner has not seen. They say what the
// whole of it is for, and only then does it run. A program they read wrong comes back at the end.
const ReadPanel: React.FC<ReadPanelProps> = ({ run, unitNumber, isCompact, onReplay }) => {
    const { reading, card, phase, pick, isRight } = run
    const label = `Unit ${unitNumber} reading`
    const count = reading.cards.length

    const bodyRef = useRef<HTMLDivElement>(null)

    // What is new is read from the top: the next program, or how the answer did.
    useEffect(() => {
        bodyRef.current?.scrollTo({ top: 0 })
    }, [phase, run.turn])

    const proceed = () => {
        if (phase === 'ask') run.check()
        else if (phase === 'told') run.goOn()
    }

    // Enter or Space presses the big button. The answers take the number keys themselves.
    useHotkeys('enter, space', event => {
        const isOnExercise = !!document.activeElement?.closest('[data-exercise]')
        if (isOnControl() && !(event.key === 'Enter' && isOnExercise)) return
        event.preventDefault()
        proceed()
    }, { enabled: phase !== 'solved' }, [proceed])

    // one mark for each program: filled once it was read right
    const marks = (
        <div role='img' aria-label={`${run.rightCount} of ${count} programs read right`} className='flex shrink-0 items-center gap-1.5'>
            {reading.cards.map((_, index) => (
                <span key={index} className={cn('h-2 rounded-full', isCompact ? 'w-4' : 'w-6', index < run.rightCount ? 'bg-emerald-500' : 'bg-slate-200')} />
            ))}
        </div>
    )

    const ask = phase !== 'solved' && (
        <div>
            <p className='text-sm leading-relaxed text-slate-500'>{getReadLead(run.turn, run.isAgain)}</p>
            <p className='text-[15px] font-semibold leading-relaxed text-slate-900'>{READ_QUESTION}</p>
        </div>
    )

    const answers = phase !== 'solved' && (
        <div data-exercise=''>
            <ChoiceExercise
                key={run.turn}
                question={{ kind: 'choice', ask: '', why: '', choices: run.choices, answer: card.answer, inWords: true }}
                pick={pick}
                isOpen={phase === 'ask'}
                isCompact={isCompact}
                isStacked
                onPick={run.pickChoice}
            />
        </div>
    )

    const verdict = phase === 'told' && (
        <div role='status' className={cn('rounded-2xl px-3 py-2 text-sm leading-relaxed', isRight ? 'bg-emerald-100 text-emerald-950' : 'bg-rose-100 text-rose-950')}>
            <p className='flex items-center gap-2 text-base font-bold'>
                {isRight
                    ? <CircleCheckIcon aria-hidden='true' className='size-5 shrink-0 text-emerald-600' />
                    : <CircleXIcon aria-hidden='true' className='size-5 shrink-0 text-rose-600' />}
                {isRight ? READ_RIGHT : READ_MISSED}
            </p>
            {/* on a narrow screen the answers are not on show any more */}
            {!isRight && isCompact && <p className='mt-1 font-semibold'>{card.answer}.</p>}
            <p className='mt-1'><RichText text={card.why} /></p>
            {!isRight && <p className='mt-1 text-rose-900'>You will get this program once more at the end.</p>}
        </div>
    )

    // Tracing is the way to an answer when reading alone does not give one.
    const helpLinks = phase === 'ask' && (
        <button type='button' onClick={run.play} className={LINK}>
            {run.isPlaying ? <PauseIcon aria-hidden='true' className='size-3.5' /> : <PlayIcon aria-hidden='true' className='size-3.5' />}
            {run.isPlaying ? 'Pause the run' : 'Not sure? Watch it run first'}
        </button>
    )

    // at the end: what each program was for, in one list
    const recap = phase === 'solved' && (
        <div>
            <p className='mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500'>You read {count} programs</p>
            <ul className='space-y-1.5'>
                {reading.cards.map(({ answer }) => (
                    <li key={answer} className='flex items-start gap-2 text-sm leading-snug text-slate-800'>
                        <CircleCheckIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0 text-emerald-600' />
                        {answer}
                    </li>
                ))}
            </ul>
        </div>
    )

    const solved = phase === 'solved' && <SolvedNote xp={run.wasSolved ? 0 : XP.read} learned={reading.learned} />

    const getButton = () => {
        if (phase === 'solved') return <NextStep after={reading.id} className={cn(BUTTON, GREEN)} />
        if (phase === 'told') {
            return (
                <Button onClick={proceed} className={cn(BUTTON, isRight ? GREEN : BLUE)}>
                    {run.rightCount + (isRight ? 1 : 0) === count ? 'Finish' : 'Next program'}
                    <ArrowRightIcon aria-hidden='true' />
                </Button>
            )
        }
        return (
            <Button onClick={proceed} disabled={pick === undefined} className={cn(BUTTON, BLUE, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>
                Check
            </Button>
        )
    }

    if (isCompact) {
        return (
            <section aria-label={`${label}: ${reading.title}`} className='flex max-h-[56dvh] shrink-0 flex-col border-t border-slate-200 bg-white'>
                <div className='flex items-center gap-1 pl-1 pr-3 pt-1'>
                    <Link to={getPathPlace(reading.id)} aria-label='Leave the reading: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    {/* While a program waits to be read, the question stands in the top row: the program needs the room. */}
                    {phase === 'ask'
                        ? <p className='min-w-0 flex-1 truncate text-sm font-semibold text-slate-900'>What is it for?</p>
                        : <p className='min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-violet-700'>{label}</p>}
                    {marks}
                    {/* Hear the reading: the first press turns the voice on, the next ones say the line again. */}
                    <VoiceButton look='bubble' onReplay={onReplay} />
                </div>
                <div ref={bodyRef} className='min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2 pt-1'>
                    {/* One thing at a time: the question and its answers, then how the answer did. */}
                    {phase === 'ask' && <>{answers}{helpLinks}</>}
                    {verdict}
                    {solved}
                    {recap}
                </div>
                <div className='px-3 pb-2'>{getButton()}</div>
            </section>
        )
    }

    return (
        <section aria-label={`${label}: ${reading.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='flex items-start gap-3 border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='min-w-0 flex-1'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-violet-700'>{label}</p>
                    <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{reading.title}</h1>
                </div>
                <VoiceButton look='bubble' onReplay={onReplay} />
            </header>
            <div ref={bodyRef} className='min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5'>
                {phase !== 'solved' && marks}
                {ask}
                {answers}
                {helpLinks}
                {verdict}
                {recap}
            </div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {solved}
                {getButton()}
            </footer>
        </section>
    )
}

export default ReadPanel
