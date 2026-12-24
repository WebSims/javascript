import { createStepViews, parseCode, runProgram } from '@/sim/engine'
import { VERDICTS, getVerdict } from '@/components/learn/verdict'
import { Answer } from '@/containers/learn/useLessonRun'
import { Asked, TryState, askQuestion, buildCode, getBeatSteps, getTryState } from '@/lessons/beats'
import { fixProgram, getBugLines } from '@/lessons/bugs'
import { getHalfLine, getMissingLine } from '@/lessons/projectJobs'
import { buildProgram, getStartOrder, moveLine } from '@/lessons/puzzles'
import { shuffle } from '@/lessons/shuffle'
import { BugHunt, ChoiceQuestion, Goal, Lesson, Project, Puzzle, Question, ReadCard, Reading } from '@/lessons/types'

// What the coach says that is not written in a lesson, and everything a lesson, a reading, a
// puzzle or a bug hunt can say at all. Their voice is recorded ahead (see scripts/voice.mjs), so every line
// that can be heard in them has to be known here.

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

// ---- readings ----

// the question of every program, and what leads up to it: for the first program, for each one
// after it, and for a program the learner got wrong that comes back at the end
export const READ_QUESTION = 'What is this program for?'
export const READ_FIRST_LINE = 'This time you read before the program runs.'
export const READ_NEXT_LINE = 'Here is the next program.'
export const READ_AGAIN_LINE = 'This program once more.'
export const READ_RIGHT = 'Right!'
export const READ_MISSED = 'Not quite.'

// What leads up to the question of a program: `turn` counts the programs shown so far, from 0.
export const getReadLead = (turn: number, isAgain: boolean) => isAgain ? READ_AGAIN_LINE : turn === 0 ? READ_FIRST_LINE : READ_NEXT_LINE

// What the learner hears back about their answer, before the run shows it.
export const getReadVerdict = (card: ReadCard, isRight: boolean) => `${isRight ? READ_RIGHT : READ_MISSED} ${card.why} Watch it run.`

// A program of a reading as a question of practice. The answers stand in another order than in
// the reading, so the learner reads them and does not go by their place.
export const getReadQuestion = (card: ReadCard): ChoiceQuestion => {
    const [first, ...rest] = shuffle([card.answer, ...card.wrong], card.code.length)
    return { kind: 'choice', ask: READ_QUESTION, choices: [...rest, first], inWords: true, answer: card.answer, why: card.why }
}

// ---- puzzles and bug hunts ----

export const SOLVED_LINE = 'Solved!'
// bug hunt: what to do first
export const HUNT_LINE = 'Watch the program run. Then tap the line with the bug.'

const UNREADABLE_LINE = 'The computer can\'t read the program in this order. Every `{` needs its `}` further down, with the lines that belong to it in between.'

// Why a program stopped, in the words of the lessons. Lines in a wrong order mostly read a box
// too early: those two errors get a sentence of their own. So do calls that never end.
const explainStop = (message: string) => {
    const early = /Cannot access '(\w+)' before initialization/.exec(message)
    if (early) return `Your program stopped: a line reads \`${early[1]}\` before the line that makes \`${early[1]}\` has run. Watch it run to see where.`
    const missing = /ReferenceError: (\w+) is not defined/.exec(message)
    if (missing) return `Your program stopped: a line reads \`${missing[1]}\`, but there is no box with that name at that moment. Watch it run to see where.`
    if (message.includes('Maximum call stack size exceeded')) return 'Your program stopped: a function called itself again and again, without end. Watch it run: which line could stop the calls, and does it come first?'
    return message.replace('Play it to see where.', 'Watch it run to see where.').replace('Play it to see.', 'Watch it run to see.')
}

// How the program of a puzzle did, when it did not reach the goals. '' while there is nothing to say.
export const getPuzzleVerdict = (tryState: TryState, isUnreadable: boolean) => {
    if (tryState.status === 'broken') return isUnreadable ? UNREADABLE_LINE : explainStop(tryState.message)
    if (tryState.status !== 'not-yet') return ''
    return tryState.value === undefined
        ? `Not there yet. There is no \`${tryState.goal.variable}\` with a value at the end. Watch your program run to see why.`
        : `Not there yet. Right now \`${tryState.goal.variable}\` ends as \`${tryState.value}\`, not \`${tryState.goal.equals}\`. Watch your program run to see why.`
}

// Bug hunt: the line the learner blamed is not the wrong one. `line` counts from 0.
export const getMissLine = (line: number) => `Not line ${line + 1}: that line does what it should. Watch memory, and find where it first goes wrong.`

// Bug hunt: how the program did with a fix that does not fix it. '' while there is nothing to say.
export const getFixVerdict = (fix: string, tryState: TryState) => {
    if (tryState.status === 'broken') return tryState.message
    if (tryState.status !== 'not-yet') return ''
    return `Not fixed yet. With \`${fix}\`, \`${tryState.goal.variable}\` ends as \`${tryState.value ?? 'nothing'}\`, not \`${tryState.goal.equals}\`. Watch it run, then try another line.`
}

// What the simulator says about a program, here where there is no page to run it: the same
// as the page would (see useFiles and useRun).
const tryCode = (code: string, goals: Goal[]): { tryState: TryState, isUnreadable: boolean } => {
    const tried = { draft: code, astError: null, simulatorError: null, isRunning: false, steps: [], stepsCode: code }
    let program: ReturnType<typeof parseCode>
    try {
        program = parseCode(code)
    } catch (error) {
        return { tryState: getTryState({ ...tried, astError: String(error) }, goals), isUnreadable: true }
    }
    try {
        return { tryState: getTryState({ ...tried, steps: runProgram(program) }, goals), isUnreadable: false }
    } catch (error) {
        return { tryState: getTryState({ ...tried, simulatorError: error instanceof Error ? error.message : 'Unknown error' }, goals), isUnreadable: false }
    }
}

const puzzleTexts = new WeakMap<Puzzle, string[]>()

// Every text that can be heard in a puzzle: its task, hint and ending, the steps of the
// program in an order that works, and how the program does with the lines as they start or
// with one line out of place. The steps of such a program are not recorded: see useStepNarration.
export const getPuzzleTexts = (puzzle: Puzzle): string[] => {
    const known = puzzleTexts.get(puzzle)
    if (known) return known
    const solved = puzzle.lines.map((_, index) => index)
    const orders = [getStartOrder(puzzle), ...solved.flatMap(from => solved.map(to => moveLine(solved, from, to)))]
    const verdicts = orders.map(order => {
        const { tryState, isUnreadable } = tryCode(buildProgram(puzzle, order), puzzle.goals)
        return getPuzzleVerdict(tryState, isUnreadable)
    })
    const texts = [puzzle.task, puzzle.hint, SOLVED_LINE, puzzle.learned, UNREADABLE_LINE, ...new Set(verdicts), ...getSentences(buildProgram(puzzle, solved)).sentences]
    puzzleTexts.set(puzzle, texts)
    return texts
}

// Every text that can be heard in a bug hunt: its story, hint and ending, what is said to a
// wrong line and to each fix, and the steps of the program with its bug and with each fix.
export const getBugTexts = (bug: BugHunt): string[] => {
    const texts = [bug.story, HUNT_LINE, bug.hint, bug.found, SOLVED_LINE, bug.learned, ...getSentences(bug.code).sentences]
    getBugLines(bug).forEach((_, line) => {
        if (line !== bug.line) texts.push(getMissLine(line))
    })
    for (const fix of [bug.fix, ...bug.wrong]) {
        const code = fixProgram(bug, fix)
        texts.push(getFixVerdict(fix, tryCode(code, bug.goals).tryState), ...getSentences(code).sentences)
    }
    return texts
}

// Every text that can be heard in a reading: what it asks, what it says about each answer, its
// ending, and the steps of each of its programs. In practice a program that was read wrong is
// told its right answer.
export const getReadTexts = (reading: Reading): string[] => {
    const texts = [READ_QUESTION, READ_FIRST_LINE, READ_NEXT_LINE, READ_AGAIN_LINE, SOLVED_LINE, reading.learned]
    for (const card of reading.cards) {
        const question = getReadQuestion(card)
        const asked = askQuestion(question, [], card.code, 0)
        texts.push(getReadVerdict(card, true), getReadVerdict(card, false), ...getSentences(card.code).sentences)
        if (asked) texts.push(getTruthLine(question, asked))
    }
    return texts
}

// Every text that can be heard in a project: what it is for, its jobs and their hints, its
// ending, and what is said about a job that is not started or whose answer was typed in. The
// steps of the learner's own program are not recorded: see useStepNarration.
export const getProjectTexts = (project: Project): string[] => {
    const texts = [project.task, SOLVED_LINE, project.learned]
    project.jobs.forEach((job, index) => {
        texts.push(job.say, job.hint)
        if (job.needs) texts.push(job.needs.say)
        texts.push(getMissingLine(index, job))
        // the answer was typed in: the second run gives the same value as the first
        if (job.equals !== job.otherEquals) texts.push(getHalfLine(index, job, job.equals))
    })
    return texts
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
