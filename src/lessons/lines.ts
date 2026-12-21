import { createStepViews, parseCode, runProgram } from '@/core'
import { VERDICTS, getVerdict } from '@/components/learn/verdict'
import { Answer } from '@/containers/learn/useLessonRun'
import { Asked, askQuestion, buildCode, getBeatSteps } from '@/lessons/beats'
import { Lesson, Question } from '@/lessons/types'

// What the coach says that is not written in a lesson, and everything a lesson can say at all.
// The voice of the lessons is recorded ahead (see scripts/voice.mjs), so every line that can
// be heard in a lesson has to be known here.

export const TRY_LINE = 'Now you are the programmer. Finish the code and I will run it for you.'
export const PRACTICE_LINE = 'One more try at this one. Take your time.'
// practice: a question of a lesson comes back
export const REVIEW_LINE = 'Do you still know this one?'
export const REACHED_LINE = 'You did it! Press play to watch your own program run.'

const asSentence = (text: string) => /[.!?]$/.test(text) ? text : `${text}.`

// The right answer of a question, said out loud.
const getTruthLine = (question: Question, asked: Asked) => {
    const isCode = !(question.kind === 'choice' && question.inWords)
    return `The right answer is ${isCode ? `\`${asked.truthText}\`` : asked.truthText.replace(/[.!?]+$/, '')}.`
}

// What the coach says after a check: how it went, the right answer when it was missed, and why.
export const getAnswerLine = (question: Question, asked: Asked | undefined, answer: Answer, combo: number) => {
    const truth = answer.isRight || !asked ? '' : getTruthLine(question, asked)
    return `${asSentence(getVerdict(answer, combo))} ${truth} ${question.why}`
}

const getSentences = (code: string) => {
    const steps = runProgram(parseCode(code))
    const views = createStepViews(steps, code)
    const sentences: string[] = []
    for (let index = 0; index < views.length; index++) {
        const sentence = views.at(index)?.sentence
        if (sentence) sentences.push(sentence)
    }
    return { steps, sentences }
}

// Every text that can be heard in a lesson: the lines of the coach, the questions and how
// their answers went, and the sentence of every step of its program, as it is written and
// with the answer of "Your turn" built in.
export const getLessonTexts = (lesson: Lesson): string[] => {
    const { steps, sentences } = getSentences(lesson.code)
    const beatSteps = getBeatSteps(lesson, steps, lesson.code) ?? []
    const texts = [TRY_LINE, PRACTICE_LINE, REVIEW_LINE, REACHED_LINE, ...VERDICTS.map(asSentence), lesson.challenge.task, ...sentences]
    lesson.beats.forEach((beat, index) => {
        texts.push(beat.say)
        if (!beat.question) return
        texts.push(beat.question.ask, beat.question.why)
        const asked = askQuestion(beat.question, steps, lesson.code, beatSteps[index] ?? 0)
        if (asked) texts.push(getTruthLine(beat.question, asked))
    })
    texts.push(...getSentences(buildCode(lesson.challenge, lesson.challenge.answer)).sentences)
    return texts
}
