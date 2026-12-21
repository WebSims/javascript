// What an error of JavaScript's own means, in plain words, for the sentence of the step that
// throws it. undefined for an error that has no help yet.

type Help = { name: string, message: RegExp, say: string }

const HELP: Help[] = [
    {
        name: 'RangeError',
        message: /^Maximum call stack size exceeded$/,
        say: 'Too many calls wait inside each other, and there is no room for one more. Does a function here call itself without ever stopping?',
    },
]

export const explainError = (name: string, message: string): string | undefined =>
    HELP.find(help => help.name === name && help.message.test(message))?.say
