import React, { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RunMode from '@/containers/simulator/components/RunMode'
import Coach from '@/components/learn/Coach'
import LessonPlayer from '@/components/learn/LessonPlayer'
import PuzzlePanel from '@/components/learn/PuzzlePanel'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useResponsive } from '@/hooks/useResponsive'
import { usePuzzleVoice } from '@/containers/learn/useExtraVoice'
import { usePuzzleRun } from '@/containers/learn/usePuzzleRun'
import { UNITS } from '@/lessons/lessons'
import { Puzzle } from '@/lessons/types'
import { getPathPlace } from '@/lessons/path'

const PuzzleRoom: React.FC<{ puzzle: Puzzle, unitNumber: number }> = ({ puzzle, unitNumber }) => {
    const { isDesktop } = useResponsive()
    usePageTitle(puzzle.title, `Unit ${unitNumber} puzzle`, 'Lessons')
    const run = usePuzzleRun(puzzle)
    const { replay } = usePuzzleVoice(run)
    // a narrow screen shows the lines or the run, not both
    const [isWatching, setIsWatching] = useState(false)
    // There is a run to show once a program was run that the computer can read.
    const hasCanvas = run.hasRun && !run.isUnreadable

    const handleCheck = () => {
        setIsWatching(true)
        run.check()
    }

    if (!isDesktop) {
        return (
            <main className='h-dvh'>
                <h1 className='sr-only'>{puzzle.title}</h1>
                {hasCanvas && isWatching ? (
                    <RunMode player={<LessonPlayer />} isTight isRecordedOnly>
                        <PuzzlePanel run={run} unitNumber={unitNumber} view='watch' onCheck={handleCheck} onBuild={() => setIsWatching(false)} onReplay={replay} />
                    </RunMode>
                ) : <PuzzlePanel run={run} unitNumber={unitNumber} view='build' onCheck={handleCheck} onReplay={replay} />}
            </main>
        )
    }

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to={getPathPlace(puzzle.id)}>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-[26rem] shrink-0'>
                    <PuzzlePanel run={run} unitNumber={unitNumber} view='side' onCheck={handleCheck} onReplay={replay} />
                </div>
                <div className='min-w-0 flex-1'>
                    {hasCanvas ? <RunMode isRecordedOnly /> : (
                        <div className='flex h-full flex-col items-center justify-center gap-3 bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px] p-6 text-center'>
                            <Coach mood={run.isUnreadable ? 'oops' : 'thinking'} className='size-20' />
                            <p className='max-w-sm text-lg font-semibold text-slate-800'>{run.isUnreadable ? 'The computer can\'t read this program yet.' : 'Your program will run here.'}</p>
                            <p className='max-w-sm text-sm leading-relaxed text-slate-600'>
                                {run.isUnreadable
                                    ? 'A brace is out of place, so there is nothing to run. Move the lines and try again.'
                                    : 'Put the lines in order. Then run your program and watch what the computer does with it, one small step at a time.'}
                            </p>
                        </div>
                    )}
                </div>
            </main>
        </MainLayout>
    )
}

// The puzzle that closes a unit: the learner puts the lines of a program in order, and the run
// view plays whatever they built.
const PuzzlePage: React.FC = () => {
    const { unitId } = useParams()
    const unitIndex = UNITS.findIndex(unit => unit.id === unitId)
    const puzzle = UNITS[unitIndex]?.puzzle

    if (!puzzle) return <Navigate to='/learn' replace />

    return (
        <SimulatorProvider key={puzzle.id} mode='RUN'>
            <PuzzleRoom puzzle={puzzle} unitNumber={unitIndex + 1} />
        </SimulatorProvider>
    )
}

export default PuzzlePage
