// What the parser says about a mistake in the code, read into parts a beginner can use.
// The parser writes "message (line:column)", then the line with a mark under the place, and
// sometimes a note with a second place, like where a bracket was opened.

export type CodeError = {
    // what is wrong, in plain words when the mistake is a common one
    message: string
    // the parser's own words, for looking the mistake up
    raw: string
    // the place to look at, counted from 1; null when the parser gave none. For a bracket that
    // is never closed it is the bracket: the parser only stops lines later, at code that is fine.
    line: number | null
    column: number | null
    // the line where the parser stopped, when it is another line
    noticedLine: number | null
}

type Plain = [pattern: RegExp, say: (match: RegExpMatchArray) => string]

// Common mistakes, in the order they are tried.
const PLAIN: Plain[] = [
    [/^non-terminated string/, () => 'A text is missing its closing quote.'],
    [/^non-terminated template literal/, () => 'A text is missing its closing backtick.'],
    [/^':' expected in property/, () => 'Inside { }, a name and its value need a : between them.'],
    [/^';' expected/, () => 'The computer did not expect this here. Something may be missing just before it.'],
    [/^invalid expression/, () => 'The computer expected a value here.'],
    [/^Identifier '(.+)' is already declared/, match => `The name ${match[1]} is already taken. Change it without let, or pick another name.`],
    [/^'return' not in a function/, () => 'return only works inside a function.'],
    [/^missing initializer in const/, () => 'A const needs its value on the same line.'],
    [/^'identifier' expected/, () => 'A name is missing here, or this word cannot be used as a name.'],
]

// A bracket that is opened and never closed: what the parser expected, and the bracket.
const OPEN_BRACKETS: Record<string, string> = { ')': '(', '}': '{', ']': '[' }
const CLOSER = /^'([)}\]])' expected/

const PLACE = /^(.*?)\s*\((\d+):(\d+)\)$/

type Place = { line: number, column: number }

// The bracket that is still open where the parser stopped, found by reading the code up to
// that place. Texts and comments are skipped: a bracket in them opens nothing. It is used when
// the parser does not say where the bracket is.
const findOpenBracket = (code: string, open: string, stop: Place): Place | null => {
    const stack: { char: string, place: Place }[] = []
    let line = 1
    let column = 1
    for (let i = 0; i < code.length; i++) {
        if (line > stop.line || (line === stop.line && column >= stop.column)) break
        const char = code[i]
        const place = { line, column }
        const skipTo = (end: number) => {
            for (; i < end; i++) {
                if (code[i] === '\n') {
                    line++
                    column = 1
                } else {
                    column++
                }
            }
            i--
        }
        if (char === '"' || char === "'" || char === '`') {
            let end = i + 1
            while (end < code.length && code[end] !== char && (char === '`' || code[end] !== '\n')) end += code[end] === '\\' ? 2 : 1
            skipTo(Math.min(end + 1, code.length))
            continue
        }
        if (char === '/' && code[i + 1] === '/') {
            const end = code.indexOf('\n', i)
            skipTo(end === -1 ? code.length : end)
            continue
        }
        if (char === '/' && code[i + 1] === '*') {
            const end = code.indexOf('*/', i + 2)
            skipTo(end === -1 ? code.length : end + 2)
            continue
        }
        if (char === '(' || char === '{' || char === '[') stack.push({ char, place })
        else if (char === ')' || char === '}' || char === ']') stack.pop()
        if (char === '\n') {
            line++
            column = 1
        } else {
            column++
        }
    }
    for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].char === open) return stack[i].place
    }
    return null
}

// `code` is the code the parser read. With it, a bracket the parser gives no place for is found.
export const readCodeError = (error: string, code?: string): CodeError => {
    const lines = error.split('\n')
    const first = lines[0].match(PLACE)
    // an older shape: "line:column: message"
    const before = lines[0].match(/^(\d+):(\d+):\s*(.*)$/)
    const raw = first ? first[1] : before ? before[3] : lines[0]
    const line = first ? Number(first[2]) : before ? Number(before[1]) : null
    const column = first ? Number(first[3]) + 1 : before ? Number(before[2]) + 1 : null

    const note = lines.find(text => text.startsWith('note:'))?.match(PLACE)

    // The parser also says where the bracket was opened. That is the place to look at.
    const closer = raw.match(CLOSER)?.[1]
    if (closer) {
        const open = OPEN_BRACKETS[closer]
        const place = note
            ? { line: Number(note[2]), column: Number(note[3]) + 1 }
            : code !== undefined && line !== null && column !== null ? findOpenBracket(code, open, { line, column }) : null
        if (place) {
            return { message: `This ${open} is missing its ${closer}.`, raw, line: place.line, column: place.column, noticedLine: line !== place.line ? line : null }
        }
        return { message: `A ${open} is missing its ${closer}.`, raw, line, column, noticedLine: null }
    }

    let message = raw
    for (const [pattern, say] of PLAIN) {
        const match = raw.match(pattern)
        if (match) {
            message = say(match)
            break
        }
    }

    return { message, raw, line, column, noticedLine: null }
}

// One line for a small space: "Line 2: This ( is missing its )."
export const toFriendlyError = (error: string, code?: string) => {
    const { message, line } = readCodeError(error, code)
    return line === null ? message : `Line ${line}: ${message}`
}

export type CodeExcerpt = {
    // the lines to show, with their numbers
    lines: { number: number, text: string }[]
    // the line the mark stands under, and how many characters in
    markLine: number
    markColumn: number
}

// The lines around a place of the code, like a mistake: up to two before it and one after it.
// A mistake past the end of the code is marked at the end of the last line.
export const getCodeExcerpt = (code: string, error: Pick<CodeError, 'line' | 'column'>, before = 2, after = 1): CodeExcerpt | null => {
    if (error.line === null) return null
    const all = code.split('\n')
    const markLine = Math.min(error.line, all.length)
    const first = Math.max(1, markLine - before)
    const last = Math.min(all.length, markLine + after)
    const lines = []
    for (let number = first; number <= last; number++) lines.push({ number, text: all[number - 1] ?? '' })
    const markColumn = error.line > all.length ? all[markLine - 1].length + 1 : Math.max(1, error.column ?? 1)
    return { lines, markLine, markColumn }
}
