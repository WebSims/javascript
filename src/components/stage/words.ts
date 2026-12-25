import { useWords } from '@/hooks/useLevel'

// The names on the stage, by level: plain words for a beginner, JavaScript's own for an
// advanced learner. The sentences of the steps have their words in core/stepViews.
const WORDS = {
    beginner: { main: 'Main program', open: 'Open now', memory: 'Memory', kept: 'Kept alive', keptFor: 'Kept for', objects: 'Objects', peek: 'Objects this call uses', scrolls: 'Functions', functionScroll: 'Function', classScroll: 'Class', noName: 'no name' },
    advanced: { main: 'Global', open: 'On the call stack now', memory: 'Scope', kept: 'Closure', keptFor: 'Closure of', objects: 'Heap', peek: 'Heap objects this call uses', scrolls: 'Function objects', functionScroll: 'Function object', classScroll: 'Class', noName: 'anonymous' },
}

export const useStageWords = () => useWords(WORDS)

// The title of a card: the main program has a name of its own at each level.
export const useCardTitle = (title: string, depth: number) => {
    const words = useStageWords()
    return depth === 0 && title === WORDS.beginner.main ? words.main : title
}
