import { useWords } from '@/hooks/useLevel'

// The names on the stage, by level: plain words for a beginner, JavaScript's own for an
// advanced learner. The sentences of the steps have their words in core/stepViews.
const WORDS = {
    beginner: { main: 'Main program', mainScroll: 'The code of the main program', open: 'Open now', memory: 'Memory', kept: 'Kept alive', keptFor: 'Kept for', peek: 'Objects this call uses', scrolls: 'Functions', functionScroll: 'Function', classScroll: 'Class', noName: 'no name', waiting: 'What waits to run later', next: 'Next in line', timers: 'Timers' },
    advanced: { main: 'Global', mainScroll: 'The source code of the script', open: 'On the call stack now', memory: 'Scope', kept: 'Closure', keptFor: 'Closure of', peek: 'Heap objects this call uses', scrolls: 'Function objects', functionScroll: 'Function object', classScroll: 'Class', noName: 'anonymous', waiting: 'Event loop: what waits to run later', next: 'Microtask queue', timers: 'Timers' },
}

export const useStageWords = () => useWords(WORDS)

// The title of a card: the main program has a name of its own at each level.
export const useCardTitle = (title: string, depth: number) => {
    const words = useStageWords()
    return depth === 0 && title === WORDS.beginner.main ? words.main : title
}
