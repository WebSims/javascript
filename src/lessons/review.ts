import { LESSONS } from '@/lessons/lessons'
import { Progress, getDay, save } from '@/lessons/progress'
import { Anchor, Lesson } from '@/lessons/types'

// Practice: the questions of the lessons come back later, so that what was learned stays.
// Every question the learner has answered sits in a box. A right answer moves it up a box,
// and a higher box waits longer before the question is due again. A wrong answer puts it back
// in the first box, where it is due at once. (Spaced practice, after Leitner.)

export type Card = {
    box: number
    // the day the question is due again, like '2026-12-21'
    due: string
}

// The card of every question that was answered, by the key of the question.
export type Review = Record<string, Card>

// A question that can be asked in practice.
export type ReviewItem = {
    key: string
    lesson: Lesson
    // the part of the lesson that asks it
    beatIndex: number
}

// How many days a question waits in each box.
export const WAITS = [0, 1, 3, 7, 16, 35]

// How many questions one practice asks.
export const SESSION_SIZE = 5

const STORAGE_KEY = 'learnReview'

// A question is known by where it is asked, not by its number: a lesson can get a new part.
export const getQuestionKey = (lessonId: string, at: Anchor) =>
    `${lessonId}/${typeof at === 'string' ? at : `${at.on}/${at.step ?? 'executing'}/${at.visit ?? 1}`}`

// Every question of the path, in its order.
export const REVIEW_ITEMS: ReviewItem[] = LESSONS.flatMap(lesson =>
    lesson.beats.flatMap((beat, beatIndex) => beat.question ? [{ key: getQuestionKey(lesson.id, beat.at), lesson, beatIndex }] : []))

export const addDays = (day: string, days: number) => {
    const [year, month, date] = day.split('-').map(Number)
    return getDay(new Date(year, month - 1, date + days))
}

const isDue = (card: Card, today: string) => card.due <= today

// A question was answered. One that is asked before it is due stays where it is when the
// answer is right: only a question that had time to fade shows that it was kept.
export const grade = (review: Review, key: string, isRight: boolean, today: string): Review => {
    const card = review[key]
    if (isRight && card && !isDue(card, today)) return review
    const box = isRight ? Math.min((card?.box ?? 0) + 1, WAITS.length - 1) : 0
    return { ...review, [key]: { box, due: addDays(today, WAITS[box]) } }
}

// The questions to practice, best first: the ones that are due, lowest box and oldest first.
// Then the ones of finished lessons that were never answered here, one of every lesson before
// the second of any. `later` are the ones that are not due yet, soonest first.
const sortItems = (review: Review, progress: Progress, today: string) => {
    const due = REVIEW_ITEMS
        .filter(item => review[item.key] && isDue(review[item.key], today))
        .sort((a, b) => review[a.key].box - review[b.key].box || review[a.key].due.localeCompare(review[b.key].due))
    const fresh = REVIEW_ITEMS
        .filter(item => !review[item.key] && progress[item.lesson.id]?.done)
        .sort((a, b) => a.beatIndex - b.beatIndex)
    const later = REVIEW_ITEMS
        .filter(item => review[item.key] && !isDue(review[item.key], today))
        .sort((a, b) => review[a.key].due.localeCompare(review[b.key].due))
    return { ready: [...due, ...fresh], later }
}

// How many questions wait for practice today.
export const countReady = (review: Review, progress: Progress, today: string) => sortItems(review, progress, today).ready.length

// Whether a right answer to this question counts today: see `grade`.
export const isReady = (review: Review, key: string, today: string) => !review[key] || isDue(review[key], today)

// The questions of one practice: the ones that are ready. When none is, the next ones to come
// due are asked ahead of their day, so practice is never empty once a question was answered.
export const pickSession = (review: Review, progress: Progress, today: string, size = SESSION_SIZE): ReviewItem[] => {
    const { ready, later } = sortItems(review, progress, today)
    return (ready.length > 0 ? ready : later).slice(0, size)
}

export const readReview = (): Review => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
        const cards = Object.entries(saved).filter(([, card]) =>
            !!card && typeof card === 'object' && Number.isInteger((card as Card).box) && typeof (card as Card).due === 'string')
        return Object.fromEntries(cards) as Review
    } catch {
        // storage can be blocked, or hold something else
        return {}
    }
}

// Keeps how an answer went, in a lesson or in practice.
export const gradeAnswer = (key: string, isRight: boolean) => {
    save(STORAGE_KEY, grade(readReview(), key, isRight, getDay()))
}
