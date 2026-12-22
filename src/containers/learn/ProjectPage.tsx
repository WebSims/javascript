import React, { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RunMode from '@/containers/simulator/components/RunMode'
import Coach from '@/components/learn/Coach'
import LessonPlayer from '@/components/learn/LessonPlayer'
import ProjectPanel from '@/components/learn/ProjectPanel'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useResponsive } from '@/hooks/useResponsive'
import { useProjectVoice } from '@/containers/learn/useExtraVoice'
import { useProjectRun } from '@/containers/learn/useProjectRun'
import { UNITS } from '@/lessons/lessons'
import { Project } from '@/lessons/types'
import { getPathPlace } from '@/lessons/path'

const ProjectRoom: React.FC<{ project: Project, unitNumber: number }> = ({ project, unitNumber }) => {
    const { isDesktop } = useResponsive()
    usePageTitle(project.title, `Unit ${unitNumber} project`, 'Lessons')
    const run = useProjectRun(project)
    const { replay } = useProjectVoice(run)
    // a narrow screen shows the code or the run, not both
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
                <h1 className='sr-only'>{project.title}</h1>
                {hasCanvas && isWatching ? (
                    <RunMode player={<LessonPlayer />} isTight isRecordedOnly>
                        <ProjectPanel run={run} unitNumber={unitNumber} view='watch' onCheck={handleCheck} onWrite={() => setIsWatching(false)} onReplay={replay} />
                    </RunMode>
                ) : <ProjectPanel run={run} unitNumber={unitNumber} view='write' onCheck={handleCheck} onReplay={replay} />}
            </main>
        )
    }

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to={getPathPlace(project.id)}>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-[28rem] shrink-0'>
                    <ProjectPanel run={run} unitNumber={unitNumber} view='side' onCheck={handleCheck} onReplay={replay} />
                </div>
                <div className='min-w-0 flex-1'>
                    {hasCanvas ? <RunMode isRecordedOnly /> : (
                        <div className='flex h-full flex-col items-center justify-center gap-3 bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px] p-6 text-center'>
                            <Coach mood={run.isUnreadable ? 'oops' : 'thinking'} className='size-20' />
                            <p className='max-w-sm text-lg font-semibold text-slate-800'>{run.isUnreadable ? 'The computer can\'t read this program yet.' : 'Your program will run here.'}</p>
                            <p className='max-w-sm text-sm leading-relaxed text-slate-600'>
                                {run.isUnreadable
                                    ? 'Something in the code is not written the way the computer needs it. Look at the last line you wrote, and try again.'
                                    : 'Write the code for the first job. Then run your program and watch what the computer does with it, one small step at a time.'}
                            </p>
                        </div>
                    )}
                </div>
            </main>
        </MainLayout>
    )
}

// The project that closes a unit: the learner writes a small program alone, and the run view
// plays whatever they wrote.
const ProjectPage: React.FC = () => {
    const { unitId } = useParams()
    const unitIndex = UNITS.findIndex(unit => unit.id === unitId)
    const project = UNITS[unitIndex]?.project

    if (!project) return <Navigate to='/learn' replace />

    return (
        <SimulatorProvider key={project.id} mode='RUN'>
            <ProjectRoom project={project} unitNumber={unitIndex + 1} />
        </SimulatorProvider>
    )
}

export default ProjectPage
