import { useCallback, useState } from 'react'
import { LESSONS } from '@/lessons/lessons'
import { LessonProgress } from '@/lessons/types'

// What the learner has done so far, kept in the browser.

export type Progress = Record<string, LessonProgress>

const STORAGE_KEY = 'learnProgress'

const NO_PROGRESS: LessonProgress = { done: false, sharp: false, turn: false }

export const STARS_PER_LESSON = 3

export const readProgress = (): Progress => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
        // storage can be blocked, or hold something else
        return {}
    }
}

// What is earned stays earned: watching a lesson again never takes a star away.
export const mergeProgress = (progress: Progress, lessonId: string, earned: Partial<LessonProgress>): Progress => {
    const before = progress[lessonId] ?? NO_PROGRESS
    return {
        ...progress,
        [lessonId]: {
            done: before.done || !!earned.done,
            sharp: before.sharp || !!earned.sharp,
            turn: before.turn || !!earned.turn,
        },
    }
}

export const countStars = (progress: LessonProgress | undefined) =>
    progress ? Number(!!progress.done) + Number(!!progress.sharp) + Number(!!progress.turn) : 0

export const countAllStars = (progress: Progress) => LESSONS.reduce((sum, lesson) => sum + countStars(progress[lesson.id]), 0)

export const countDone = (progress: Progress) => LESSONS.filter(lesson => progress[lesson.id]?.done).length

// The lesson to do next: the first one that is not done, or the last one when all are.
export const getNextUp = (progress: Progress) => LESSONS.find(lesson => !progress[lesson.id]?.done) ?? LESSONS[LESSONS.length - 1]

export const useProgress = () => {
    const [progress, setProgress] = useState(readProgress)

    const earn = useCallback((lessonId: string, earned: Partial<LessonProgress>) => {
        // read again: another tab may have earned something since
        const merged = mergeProgress(readProgress(), lessonId, earned)
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
        } catch {
            // the stars still show until the page is closed
        }
        setProgress(merged)
    }, [])

    return { progress, earn }
}
