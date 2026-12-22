import React from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useHotkeys } from 'react-hotkeys-hook'
import { MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import { usePageTitle } from '@/hooks/usePageTitle'
import RunMode from '@/containers/simulator/components/RunMode'
import LessonPanel from '@/components/learn/LessonPanel'
import LessonPlayer from '@/components/learn/LessonPlayer'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { useResponsive } from '@/hooks/useResponsive'
import { useLessonRun } from '@/containers/learn/useLessonRun'
import { getLesson } from '@/lessons/lessons'
import { Lesson } from '@/lessons/types'
import { isOnControl } from '@/lib/keyboard'
import { getPathPlace } from '@/lessons/path'

const LessonRoom: React.FC<{ lesson: Lesson }> = ({ lesson }) => {
    const { isDesktop } = useResponsive()
    const run = useLessonRun(lesson, { asksApart: !isDesktop })

    // Enter or Space goes on, like the big button. With an answer picked, Enter checks it even
    // when the keyboard is still on the answer. The exercises take the number keys themselves.
    useHotkeys('enter, space', event => {
        const isOnExercise = !!document.activeElement?.closest('[data-exercise]')
        if (isOnControl() && !(event.key === 'Enter' && run.canCheck && isOnExercise)) return
        event.preventDefault()
        run.proceed()
    }, { enabled: run.phase === 'watch' }, [run.proceed, run.canCheck])

    // Where a part starts, the coach speaks: the voice does not read those steps out.
    const quietSteps = run.phase === 'watch' && run.isReady ? run.beatSteps : undefined

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to={getPathPlace(lesson.id)}>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    // A small screen is all lesson: no header, and a small player. The card has its own way out.
    if (!isDesktop) {
        return (
            <main className='h-dvh'>
                <h1 className='sr-only'>{lesson.title}</h1>
                <RunMode quietSteps={quietSteps} player={<LessonPlayer />} isTight>
                    <LessonPanel run={run} isCompact />
                </RunMode>
            </main>
        )
    }

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-96 shrink-0'>
                    <LessonPanel run={run} isCompact={false} />
                </div>
                <div className='min-w-0 flex-1'>
                    <RunMode quietSteps={quietSteps} />
                </div>
            </main>
        </MainLayout>
    )
}

// One lesson of the beginner path: the run view with the coach beside it. Every lesson gets a
// simulator of its own, so nothing of the lesson before is left.
const LessonPage: React.FC = () => {
    const { lessonId } = useParams()
    const lesson = getLesson(lessonId)
    usePageTitle(lesson?.title, 'Lessons')

    if (!lesson) return <Navigate to='/learn' replace />

    return (
        <SimulatorProvider key={lesson.id} mode='RUN'>
            <LessonRoom lesson={lesson} />
        </SimulatorProvider>
    )
}

export default LessonPage
