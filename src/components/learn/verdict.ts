import { Answer } from '@/containers/learn/useLessonRun'

const PRAISE = ['Right!', 'Nice!', 'You got it!', 'Great!', 'On a roll!']
const SHOWN = 'Here is the answer'
const MISSED = 'Not quite'

// every first word there is, for the recorded voice
export const VERDICTS = [...PRAISE, SHOWN, MISSED]

// The first words the learner gets back after a check: shown on the banner, and said by the
// coach. `combo` is how many answers in a row were right, this one counted.
export const getVerdict = (answer: Answer, combo: number) => {
    if (answer.isRight) return PRAISE[Math.min(combo, PRAISE.length) - 1] ?? PRAISE[0]
    return answer.picked === null ? SHOWN : MISSED
}
