import { Reader } from '@/core/stepViews/reading'

// The steps of code that runs later: a job that waited in a queue starts, a promise gets its value.

export const readJob: Reader = (_, moment) => {
    moment.note.sentence = 'A job that waited in the queue runs now.'
}

export const readSettle: Reader = (_, moment) => {
    moment.note.sentence = 'The promise has its value.'
}
