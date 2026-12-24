import { useSyncExternalStore } from 'react'
import { getLevel, setLevel, subscribeLevel, type Level } from '@/lib/level'

// The word level the learner chose (beginner or advanced), and how to change it.
export const useLevel = () => {
    const level = useSyncExternalStore(subscribeLevel, getLevel, getLevel)
    return {
        level,
        isAdvanced: level === 'advanced',
        setLevel,
    }
}

// The words to show at the level that is chosen.
export const useWords = <T,>(words: Record<Level, T>): T => words[useLevel().level]
