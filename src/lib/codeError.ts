import { Place, findOpenBracket, isClosed } from '@/lib/codeBrackets'
import { findSlip, readInside } from '@/lib/codeSlips'
import { findOtherLanguage } from '@/lib/otherLanguage'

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
    [/^';' (or 'in' )?expected (inside 'for'|after 'for\()/, () => 'The three parts of a for loop need a ; between them: for (start; test; step).'],
    [/^';' expected/, () => 'The computer did not expect this here. Something may be missing just before it.'],
    [/^invalid expression/, () => 'The computer expected a value here.'],
    [/^Identifier '(.+)' is already declared/, match => `The name ${match[1]} is already taken. Change it without let, or pick another name.`],
    [/^'return' not in a function/, () => 'return only works inside a function.'],
    [/^missing initializer in const/, () => 'A const needs its value on the same line.'],
    [/^'identifier' expected/, () => 'A name is missing here, or this word cannot be used as a name.'],
    [/^'\(' expected after '(if|while)'/, match => `After ${match[1]}, the test needs ( ) around it.`],
    [/^'\(' expected after 'switch'/, () => 'After switch, the value needs ( ) around it.'],
    [/^'\(' expected after 'do-while'/, () => 'After while, the test needs ( ) around it.'],
    [/^'\(' expected after 'for'/, () => 'After for, the parts of the loop go inside ( ).'],
    [/^invalid assignment left-hand side/, () => 'Only a name can stand left of =. To compare two values, write ===.'],
    [/^invalid numeric literal/, () => 'A number cannot have letters right after it, and a name cannot start with a number.'],
    [/^'\{' expected in function/, () => 'The code of a function goes inside { }.'],
    [/^'\(' expected at start of function parameter list/, () => 'A function needs ( ) after its name, even when it takes nothing.'],
    [/^':' expected in conditional expression/, () => 'After ? come two values with a : between them: test ? a : b.'],
    [/^'catch' or 'finally' expected/, () => 'A try needs a catch right after it: try { } catch (error) { }.'],
    [/^unrecognized Unicode character \\u201[89cd]/, () => 'This is a curly quote. JavaScript needs a straight one: " or \'.'],
    [/^unrecognized Unicode character/, () => 'The computer cannot read this sign in code.'],
    [/^unexpected token after (assignment|yield)/, () => 'Two values stand side by side here. A sign like + may be missing between them.'],
    [/^the private name "(#[\w$]+)" was not declared/, match => `The class has no private field ${match[1]}. Check its spelling.`],
    [/^(empty private identifier|Private name can only be used)/, () => 'JavaScript does not know # here. A comment starts with //.'],
    [/^non-terminated block comment/, () => 'A comment that starts with /* is missing its */.'],
    [/^non-terminated regular expression/, () => 'A pattern that starts with / is missing its closing /.'],
    [/^invalid property name/, () => 'A name is missing here. Is there a comma too many, or a bracket missing?'],
    [/^unexpected token in type annotation/, () => 'A : after a name does not work here. A value is given with =.'],
    [/^duplicate constructors in class/, () => 'A class can have only one constructor.'],
    [/^super not allowed here/, () => 'super only works inside a class that extends another class.'],
    [/^':' expected after 'case/, () => 'A colon is missing: a case ends with one, like case 1: or default:'],
    [/^'case' or 'default' expected/, () => 'Inside a switch, each part starts with case or default, like case 1:'],
    [/^'\{' expected after '(\w+)/, match => `After ${match[1]}, the code goes inside { }.`],
    [/^Mixing '\?\?'/, () => '?? cannot stand beside || or && without ( ). Put ( ) around one of the pairs.'],
]

// A bracket that is opened and never closed: what the parser expected, and the bracket.
const OPEN_BRACKETS: Record<string, string> = { ')': '(', '}': '{', ']': '[' }
const CLOSER = /^'([)}\]])' expected/

const PLACE = /^(.*?)\s*\((\d+):(\d+)\)$/

// `break` or `continue` outside every loop. Most often it stands in the function given to
// forEach: that function is not the loop, so nothing there can leave it.
const LEAVER = /^'(break|continue)' not within a loop/

const sayLeaver = (word: string, code: string | undefined, stop: Place | null) => {
    const plain = word === 'break' ? 'break only works inside a loop or a switch.' : 'continue only works inside a loop.'
    const open = code !== undefined && stop ? findOpenBracket(code, '(', stop) : null
    if (code === undefined || !open) return plain
    const before = code.split('\n')[open.line - 1].slice(0, open.column - 1)
    if (!/\.forEach\s*$/.test(before)) return plain
    return word === 'break'
        ? 'break cannot stop forEach: it only works in a loop or a switch. A for...of loop can stop early.'
        : 'continue only works in a loop. In the function of forEach, return goes on to the next item.'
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

    const stop = line !== null && column !== null ? { line, column } : null

    // Code that is another language as a whole: no single place is the mistake.
    const other = code !== undefined ? findOtherLanguage(code) : null
    if (other) return { message: other.message, raw, line: other.place.line, column: other.place.column, noticedLine: null }

    const leaver = raw.match(LEAVER)?.[1]
    if (leaver) return { message: sayLeaver(leaver, code, stop), raw, line, column, noticedLine: null }

    // A slip of the hand that is read from the code around the place.
    const slip = code !== undefined && stop ? findSlip(raw, code, stop) : null
    if (slip) return { message: slip.message, raw, line: slip.place?.line ?? line, column: slip.place?.column ?? column, noticedLine: null }

    // The parser also says where the bracket was opened. That is the place to look at.
    const closer = raw.match(CLOSER)?.[1]
    if (closer) {
        const open = OPEN_BRACKETS[closer]
        const place = note
            ? { line: Number(note[2]), column: Number(note[3]) + 1 }
            : code !== undefined && stop ? findOpenBracket(code, open, stop) : null
        // The bracket does get closed further down: the mistake is what stands inside.
        if (place && code !== undefined && stop && isClosed(code, place)) {
            const inside = readInside(raw, code, stop, open, closer)
            return { message: inside.message, raw, line: inside.place?.line ?? line, column: inside.place?.column ?? column, noticedLine: inside.place ? line : null }
        }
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
