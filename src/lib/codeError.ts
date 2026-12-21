// What the parser says about a mistake in the code, read into parts a beginner can use.
// The parser writes "message (line:column)", then the line with a mark under the place, and
// sometimes a note with a second place, like where a bracket was opened.

export type CodeError = {
    // what is wrong, in plain words when the mistake is a common one
    message: string
    // the parser's own words, for looking the mistake up
    raw: string
    // the place, counted from 1; null when the parser gave none
    line: number | null
    column: number | null
    // the line where the trouble may have started, when it is another line
    startLine: number | null
}

type Plain = [pattern: RegExp, say: (match: RegExpMatchArray) => string]

// Common mistakes, in the order they are tried.
const PLAIN: Plain[] = [
    [/^non-terminated string/, () => 'A text is missing its closing quote.'],
    [/^non-terminated template literal/, () => 'A text is missing its closing backtick.'],
    [/^'\)' expected/, () => 'A ( is missing its ).'],
    [/^'\}' expected/, () => 'A { is missing its }.'],
    [/^'\]' expected/, () => 'A [ is missing its ].'],
    [/^':' expected in property/, () => 'Inside { }, a name and its value need a : between them.'],
    [/^';' expected/, () => 'The computer did not expect this here. Something may be missing just before it.'],
    [/^invalid expression/, () => 'The computer expected a value here.'],
    [/^Identifier '(.+)' is already declared/, match => `The name ${match[1]} is already taken. Change it without let, or pick another name.`],
    [/^'return' not in a function/, () => 'return only works inside a function.'],
    [/^missing initializer in const/, () => 'A const needs its value on the same line.'],
    [/^'identifier' expected/, () => 'A name is missing here, or this word cannot be used as a name.'],
]

const PLACE = /^(.*?)\s*\((\d+):(\d+)\)$/

export const readCodeError = (error: string): CodeError => {
    const lines = error.split('\n')
    const first = lines[0].match(PLACE)
    // an older shape: "line:column: message"
    const before = lines[0].match(/^(\d+):(\d+):\s*(.*)$/)
    const raw = first ? first[1] : before ? before[3] : lines[0]
    const line = first ? Number(first[2]) : before ? Number(before[1]) : null
    const column = first ? Number(first[3]) + 1 : before ? Number(before[2]) + 1 : null

    const note = lines.find(text => text.startsWith('note:'))?.match(PLACE)
    const noteLine = note ? Number(note[2]) : null

    let message = raw
    for (const [pattern, say] of PLAIN) {
        const match = raw.match(pattern)
        if (match) {
            message = say(match)
            break
        }
    }

    return { message, raw, line, column, startLine: noteLine !== null && noteLine !== line ? noteLine : null }
}

// One line for a small space: "Line 2: A ( is missing its )."
export const toFriendlyError = (error: string) => {
    const { message, line } = readCodeError(error)
    return line === null ? message : `Line ${line}: ${message}`
}

export type CodeExcerpt = {
    // the lines to show, with their numbers
    lines: { number: number, text: string }[]
    // the line the mark stands under, and how many characters in
    markLine: number
    markColumn: number
}

// The lines around a mistake. A mistake at the end of the code sits on an empty line, so the
// lines before it are shown too.
export const getCodeExcerpt = (code: string, error: CodeError, before = 2): CodeExcerpt | null => {
    if (error.line === null) return null
    const all = code.split('\n')
    const last = Math.min(error.line, all.length)
    const first = Math.max(1, last - before)
    const lines = []
    for (let number = first; number <= last; number++) lines.push({ number, text: all[number - 1] ?? '' })
    // past the last line, the mark stands at the end of the code
    const markColumn = error.line > all.length ? all[last - 1].length + 1 : Math.max(1, error.column ?? 1)
    return { lines, markLine: last, markColumn }
}
