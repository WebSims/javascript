import React from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RunMode from '@/containers/simulator/components/RunMode'
import BugPanel from '@/components/learn/BugPanel'
import LessonPlayer from '@/components/learn/LessonPlayer'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useResponsive } from '@/hooks/useResponsive'
import { useBugRun } from '@/containers/learn/useBugRun'
import { useBugVoice } from '@/containers/learn/useExtraVoice'
import { UNITS } from '@/lessons/lessons'
import { BugHunt } from '@/lessons/types'
import { getPathPlace } from '@/lessons/path'

const BugRoom: React.FC<{ bug: BugHunt, unitNumber: number }> = ({ bug, unitNumber }) => {
    const { isDesktop } = useResponsive()
    usePageTitle(bug.title, `Unit ${unitNumber} bug hunt`, 'Lessons')
    const run = useBugRun(bug)
    const { replay } = useBugVoice(run)

    if (!isDesktop) {
        return (
            <main className='h-dvh'>
                <h1 className='sr-only'>{bug.title}</h1>
                <RunMode player={<LessonPlayer />} isTight isRecordedOnly>
                    <BugPanel run={run} unitNumber={unitNumber} isCompact onReplay={replay} />
                </RunMode>
            </main>
        )
    }

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to={getPathPlace(bug.id)}>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-[26rem] shrink-0'>
                    <BugPanel run={run} unitNumber={unitNumber} isCompact={false} onReplay={replay} />
                </div>
                <div className='min-w-0 flex-1'>
                    <RunMode isRecordedOnly />
                </div>
            </main>
        </MainLayout>
    )
}

// The bug hunt of a unit: a program with one wrong line, played by the run view, for the
// learner to find and fix.
const BugPage: React.FC = () => {
    const { unitId } = useParams()
    const unitIndex = UNITS.findIndex(unit => unit.id === unitId)
    const bug = UNITS[unitIndex]?.bug

    if (!bug) return <Navigate to='/learn' replace />

    return (
        <SimulatorProvider key={bug.id} mode='RUN'>
            <BugRoom bug={bug} unitNumber={unitIndex + 1} />
        </SimulatorProvider>
    )
}

export default BugPage
