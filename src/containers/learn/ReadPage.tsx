import React from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RunMode from '@/containers/simulator/components/RunMode'
import ReadPanel from '@/components/learn/ReadPanel'
import LessonPlayer from '@/components/learn/LessonPlayer'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useResponsive } from '@/hooks/useResponsive'
import { useReadRun } from '@/containers/learn/useReadRun'
import { useReadVoice } from '@/containers/learn/useExtraVoice'
import { UNITS } from '@/lessons/lessons'
import { Reading } from '@/lessons/types'
import { getPathPlace } from '@/lessons/path'

const ReadRoom: React.FC<{ reading: Reading, unitNumber: number }> = ({ reading, unitNumber }) => {
    const { isDesktop } = useResponsive()
    usePageTitle(reading.title, `Unit ${unitNumber} reading`, 'Lessons')
    const run = useReadRun(reading)
    const { replay } = useReadVoice(run)

    if (!isDesktop) {
        // While the program waits to be read, the player stays away: the whole program has to
        // fit above the question on a small phone.
        const isReading = run.phase === 'ask' && !run.hasStarted
        return (
            <main className='h-dvh'>
                <h1 className='sr-only'>{reading.title}</h1>
                <RunMode player={isReading ? <></> : <LessonPlayer />} isTight isRecordedOnly>
                    <ReadPanel run={run} unitNumber={unitNumber} isCompact onReplay={replay} />
                </RunMode>
            </main>
        )
    }

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to={getPathPlace(reading.id)}>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-[26rem] shrink-0'>
                    <ReadPanel run={run} unitNumber={unitNumber} isCompact={false} onReplay={replay} />
                </div>
                <div className='min-w-0 flex-1'>
                    <RunMode isRecordedOnly />
                </div>
            </main>
        </MainLayout>
    )
}

// The reading of a unit: small programs on the canvas that the learner reads before the run
// view plays them.
const ReadPage: React.FC = () => {
    const { unitId } = useParams()
    const unitIndex = UNITS.findIndex(unit => unit.id === unitId)
    const reading = UNITS[unitIndex]?.reading

    if (!reading) return <Navigate to='/learn' replace />

    return (
        <SimulatorProvider key={reading.id} mode='RUN'>
            <ReadRoom reading={reading} unitNumber={unitIndex + 1} />
        </SimulatorProvider>
    )
}

export default ReadPage
