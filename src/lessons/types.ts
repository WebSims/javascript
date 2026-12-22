import type { ExecStepType } from '@/core/types'

// Where in the run a part of a lesson starts: the first step, the last step, or the step of a
// given kind on a piece of the code. `on` is the first line of that piece, as it is written.
// `visit` picks which time the run gets there (a loop gets to its lines many times).
export type Anchor =
    | 'start'
    | 'end'
    | { on: string, step?: ExecStepType, visit?: number }

// The learner says what the code will do, then watches the computer do it. There are three
// kinds of questions. For two of them the engine itself gives the right answer.
type QuestionBase = {
    ask: string
    // said once the learner has answered
    why: string
}

// Pick one answer of a few.
export type ChoiceQuestion = QuestionBase & {
    kind: 'choice'
    choices: string[]
    // the choices are plain sentences, not code
    inWords?: boolean
    answer: string
    // What makes the answer right: this variable holds this value when the run ends, or at `at`.
    // The tests check it against the engine.
    proof?: { variable: string, value: string, at?: Anchor }
}

// Fill the memory: put a value in the box of each of these variables. The right values are
// what the variables hold when the run ends, or at `at`. `extras` are wrong values to pick from.
export type BoxesQuestion = QuestionBase & {
    kind: 'boxes'
    boxes: string[]
    extras: string[]
    at?: Anchor
}

// Tap the line the computer runs next. The right line is the next one the run goes to.
export type LineQuestion = QuestionBase & {
    kind: 'line'
}

export type Question = ChoiceQuestion | BoxesQuestion | LineQuestion

// What the learner picked: an answer, a value for every box, or the number of a line (from 0).
export type Picked = string | string[] | number

// One part of a lesson: what the coach says from this step on. The player stops here.
// Texts can mark `code` and **key words**.
export type Beat = {
    at: Anchor
    say: string
    question?: Question
}

// What the learner's own code has to do: leave a value in a variable when the program ends.
export type Goal = {
    variable: string
    equals: string
}

// The learner builds the missing piece of the code from tiles. `template` is the code with
// `___` where the piece goes. Whatever they build, the engine decides whether it reaches the goal.
export type Challenge = {
    task: string
    hint: string
    goal: Goal
    template: string
    tiles: string[]
    // tiles that reach the goal, in order: shown when the learner asks for an answer
    answer: string[]
}

export type Lesson = {
    id: string
    title: string
    // one line for the list of lessons
    summary: string
    // the new pieces of code it shows
    words: string[]
    code: string
    // its program stops with an error, on purpose: the error is what the lesson shows
    stops?: boolean
    beats: Beat[]
    learned: string[]
    challenge: Challenge
}

// The lines of a small program, mixed up: the learner puts them in order. Whatever order they
// pick, the engine runs it and decides whether every goal is reached.
export type Puzzle = {
    // its own among the lessons too: what was earned is kept under it
    id: string
    title: string
    // what the program has to do
    task: string
    hint: string
    // the lines in an order that reaches the goals, each with its own indent
    lines: string[]
    goals: Goal[]
    // said when it is solved
    learned: string
}

// A small program that does not do what it should: one line of it is wrong. The learner
// watches it run, finds the line, and picks the line that fixes it. The engine runs the fixed
// program and decides whether every goal is reached.
export type BugHunt = {
    // its own among the lessons and puzzles: what was earned is kept under it
    id: string
    title: string
    // what the program should do, and what it does now
    story: string
    hint: string
    code: string
    // the line that is wrong, counted from 0
    line: number
    // the line that fixes it, and lines that don't
    fix: string
    wrong: string[]
    goals: Goal[]
    // said when the wrong line is found, and when it is fixed
    found: string
    learned: string
}

// One small program to read. The learner says what the whole of it is for before it runs, and
// the run shows whether they read it right.
export type ReadCard = {
    code: string
    // what the program is for, and what it is not for, in plain words
    answer: string
    wrong: string[]
    // said once the learner has answered: how the code tells
    why: string
    // where the program ends: what the run shows
    goals: Goal[]
}

// A few small programs to read, after the lessons of a unit: tracing a program line by line
// is one skill, saying what all its lines do together is the next one.
export type Reading = {
    // its own among the lessons, puzzles, bug hunts and projects: what was earned is kept under it
    id: string
    title: string
    cards: ReadCard[]
    learned: string
}

// One thing the program of a project has to do. It is done when `variable` ends with the right
// value: `equals` with the project's given lines, `otherEquals` with its other given lines.
export type Job = {
    say: string
    variable: string
    equals: string
    otherEquals: string
    // a nudge, in words
    hint: string
    // What the learner's lines can look like when this job and the ones before it are done:
    // shown when the hint was not enough. The `how` of the last job does every job.
    how: string
    // what the code has to hold as well, like a function with a name: a pattern for the code,
    // and what to say when it is not there
    needs?: { pattern: string, say: string }
}

// A small program the learner writes alone, at the end of a unit. It starts with a few given
// lines and has a list of jobs. The engine runs it twice: as it is, and with other values in
// the given lines. So an answer has to be worked out by the code: typing it in is not enough.
export type Project = {
    // its own among the lessons, puzzles and bug hunts: what was earned is kept under it
    id: string
    title: string
    // what the program is for
    task: string
    // the lines the program starts with, which the learner can't change
    given: string
    // the same lines with other values, for the second run
    otherGiven: string
    jobs: Job[]
    // said when it is solved
    learned: string
}

// A group of lessons on the path that belong together. Its puzzle, its bug hunt and its
// project come after its lessons.
export type Unit = {
    id: string
    title: string
    // one line for the path
    summary: string
    lessons: Lesson[]
    reading?: Reading
    puzzle?: Puzzle
    bug?: BugHunt
    project?: Project
}

// What the learner earned in a lesson. Each one is a star.
export type LessonProgress = {
    // watched to the end
    done: boolean
    // answered every question right
    sharp: boolean
    // reached the goal of "Your turn"
    turn: boolean
}
