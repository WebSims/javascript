import { useCallback, useState } from 'react'
import { LESSONS } from '@/lessons/lessons'
import { LessonProgress } from '@/lessons/types'

// What the learner has done so far, kept in the browser.

export type Progress = Record<string, LessonProgress>

const STORAGE_KEY = 'learnProgress'

const NO_PROGRESS: LessonProgress = { done: false, sharp: false, turn: false }

export const STARS_PER_LESSON = 3

const readProgress = (): Progress => {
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

// Points and the streak of days, like in a language app: they make coming back count.
export type Stats = {
    xp: number
    // days in a row with a finished lesson or practice, as of `lastDay`
    streak: number
    // the last day one was finished, like '2026-12-18', or '' for never
    lastDay: string
}

const STATS_KEY = 'learnStats'

const NO_STATS: Stats = { xp: 0, streak: 0, lastDay: '' }

// What the learner gets points for.
export const XP = { answer: 10, lesson: 20, turn: 15, review: 5, puzzle: 25, bug: 25 }

const readStats = (): Stats => {
    try {
        const saved = JSON.parse(localStorage.getItem(STATS_KEY) || '{}')
        return {
            xp: Number(saved?.xp) || 0,
            streak: Number(saved?.streak) || 0,
            lastDay: typeof saved?.lastDay === 'string' ? saved.lastDay : '',
        }
    } catch {
        return NO_STATS
    }
}

// A day as the learner's own calendar has it.
export const getDay = (date = new Date()) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const getDayBefore = (day: string) => {
    const [year, month, date] = day.split('-').map(Number)
    return getDay(new Date(year, month - 1, date - 1))
}

// A lesson was finished today: the streak grows when the last one was yesterday, stays when
// it was today already, and starts again at 1 after a day without one.
export const addDay = (stats: Stats, today: string): Stats => {
    if (stats.lastDay === today) return stats
    return { ...stats, streak: stats.lastDay === getDayBefore(today) ? stats.streak + 1 : 1, lastDay: today }
}

// The streak as it stands today: it is lost after a whole day without a lesson.
export const getStreak = (stats: Stats, today: string) =>
    stats.lastDay === today || stats.lastDay === getDayBefore(today) ? stats.streak : 0

export const save = (key: string, value: unknown) => {
    try {
        localStorage.setItem(key, JSON.stringify(value))
    } catch {
        // it still shows until the page is closed
    }
}

export const useProgress = () => {
    const [progress, setProgress] = useState(readProgress)
    const [stats, setStats] = useState(readStats)

    const earn = useCallback((lessonId: string, earned: Partial<LessonProgress>) => {
        // read again: another tab may have earned something since
        const merged = mergeProgress(readProgress(), lessonId, earned)
        save(STORAGE_KEY, merged)
        setProgress(merged)
    }, [])

    // Adds points. With `isDayDone` (a lesson or a practice was finished), today also counts
    // for the streak.
    const earnXp = useCallback((points: number, isDayDone = false) => {
        const before = readStats()
        const after = { ...(isDayDone ? addDay(before, getDay()) : before), xp: before.xp + points }
        save(STATS_KEY, after)
        setStats(after)
    }, [])

    return { progress, stats, earn, earnXp }
}
