import { ExecStepType } from '@/types/simulator'

// Where in the run a part of a lesson starts: the first step, the last step, or the step of a
// given kind on a piece of the code. `on` is the first line of that piece, as it is written.
// `visit` picks which time the run gets there (a loop gets to its lines many times).
export type Anchor =
    | 'start'
    | 'end'
    | { on: string, step?: ExecStepType, visit?: number }

// The learner says what the code will do, then watches the computer do it.
export type Question = {
    ask: string
    choices: string[]
    // the choices are plain sentences, not code
    inWords?: boolean
    answer: string
    // said once the learner has answered
    why: string
    // What makes the answer right: this variable holds this value when the run ends, or at `at`.
    // The tests check it against the engine.
    proof?: { variable: string, value: string, at?: Anchor }
}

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

export type Challenge = {
    task: string
    hint: string
    goal: Goal
    // code that reaches the goal, shown when the learner asks for it
    solution: string
}

export type Lesson = {
    id: string
    title: string
    // one line for the list of lessons
    summary: string
    // the new pieces of code it shows
    words: string[]
    code: string
    beats: Beat[]
    learned: string[]
    challenge: Challenge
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
