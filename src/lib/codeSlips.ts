import { Place, findOpenBracket } from '@/lib/codeBrackets'

// Slips of the hand that the parser only reports as "something is wrong here": a word typed
// wrong, a bracket too many, a comma left out. Each is read from the code around the place
// where the parser stopped, and said in words a beginner can act on.

export type Slip = {
    message: string
    // where to look, when that is not the place where the parser stopped
    place?: Place
}

// What a reader of slips gets: the parser's words, the code, and the line cut at the place
// where the parser stopped.
export type Stop = {
    raw: string
    code: string
    place: Place
    before: string
    at: string
}

// The words of JavaScript that start a piece of code, by what stands after them: a name, a
// value, the ( of a test, or a {.
const BEFORE_NAME = ['const', 'let', 'var', 'function', 'class', 'new']
const BEFORE_VALUE = ['return', 'typeof', 'throw', 'case', 'await']
const BEFORE_TEST = ['if', 'for', 'while', 'switch', 'catch', 'function']
const BEFORE_BLOCK = ['else', 'try', 'do', 'finally']
const WORDS = [...new Set([...BEFORE_NAME, ...BEFORE_VALUE, ...BEFORE_TEST, ...BEFORE_BLOCK])]

// Words that JavaScript does know in some places. One of them is never a word typed wrong.
const KNOWN = ['get', 'set', 'static', 'async', 'of', 'in', 'yield', 'null', 'true', 'false', 'this', 'super', 'import', 'export', 'extends', 'delete', 'void', 'break', 'continue', 'default', 'console', 'undefined']

const NAME_NEXT = /^\s+[A-Za-z_$]/

// Words of other languages: what stands after such a word, and what JavaScript writes.
type OtherWord = [next: RegExp, say: (word: string) => string]

const unknown = (writes: string): OtherWord[1] => word => `JavaScript does not know the word ${word}. It writes ${writes}.`
const kindOfValue: OtherWord = [NAME_NEXT, word => `JavaScript does not say what kind of value a name holds. In place of ${word}, write let.`]
const sign = (writes: string): OtherWord => [/^\s+[\w$"'`!([{-]/, word => `JavaScript writes ${writes} for ${word}.`]

const OTHER_WORDS: Record<string, OtherWord> = {
    elif: [/^\s*\(/, unknown('else if')],
    elsif: [/^\s*\(/, unknown('else if')],
    elseif: [/^\s*\(/, unknown('else if')],
    def: [NAME_NEXT, unknown('function')],
    func: [NAME_NEXT, unknown('function')],
    fn: [NAME_NEXT, unknown('function')],
    fun: [NAME_NEXT, unknown('function')],
    int: kindOfValue,
    float: kindOfValue,
    double: kindOfValue,
    string: kindOfValue,
    bool: kindOfValue,
    boolean: kindOfValue,
    char: kindOfValue,
    and: sign('&&'),
    or: sign('||'),
    not: sign('!'),
}

// `and` and `or` stand between two values. Elsewhere they are something else typed wrong.
const BETWEEN = ['and', 'or']

// How many single-letter changes, or swaps of two neighbors, turn one word into the other.
const countChanges = (a: string, b: string): number => {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) rows[0][j] = j
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
        }
    }
    return rows[a.length][b.length]
}

// Whether what follows a word fits the word of JavaScript it could be: `cosnt x` fits const,
// `cost = 5` does not.
const fits = (word: string, rest: string) => {
    const next = rest.trimStart()
    if (BEFORE_NAME.includes(word) && /^[A-Za-z_$[{]/.test(next) && rest !== next) return true
    if (BEFORE_VALUE.includes(word) && /^[A-Za-z_$"'`[{(\d-]/.test(next) && rest !== next) return true
    if (BEFORE_TEST.includes(word) && /^\(/.test(next)) return true
    if (BEFORE_BLOCK.includes(word) && /^(\{|if\b)/.test(next)) return true
    return false
}

// The word of JavaScript that `word` was meant to be: the same letters with a capital, or one
// or two letters off. undefined when it is none, or when what follows does not fit.
const findMeant = (word: string, rest: string): string | undefined => {
    const lower = word.toLowerCase()
    if (WORDS.includes(lower)) return word !== lower && fits(lower, rest) ? lower : undefined
    if (word.length < 3 || KNOWN.includes(lower)) return undefined
    return WORDS.find(known => known.length >= 3 && countChanges(lower, known) <= (known.length <= 4 ? 1 : 2) && fits(known, rest))
}

const countUses = (code: string, word: string) => code.split(new RegExp(`(?<![\\w$])${word.replace(/\$/g, '\\$')}(?![\\w$])`)).length - 1

// A word of JavaScript that is typed wrong, or with a capital letter: `cosnt x = 5`, `Let x`,
// `fro (…)`. Or a word of another language: `elif`, `int x`, `a and b`. The words looked at
// are the first one of the line, the one right before the place where the parser stopped, and
// the one at that place. A word the code uses elsewhere is a name.
const readWord = ({ code, place, before, at }: Stop): Slip | null => {
    const line = before + at
    const first = /^(\s*(?:\}\s*)?)([A-Za-z]+)/.exec(line)
    const last = /([A-Za-z]+)(\s*)$/.exec(before)
    const here = /^[A-Za-z]+/.exec(at)
    const found = [
        first && { word: first[2], column: first[1].length + 1 },
        last && { word: last[1], column: before.length - last[0].length + 1 },
        here && { word: here[0], column: place.column, isOtherOnly: true },
    ]
    for (const item of found) {
        if (!item || countUses(code, item.word) !== 1) continue
        const where = { line: place.line, column: item.column }
        const rest = line.slice(item.column - 1 + item.word.length)
        const lower = item.word.toLowerCase()
        const other = Object.prototype.hasOwnProperty.call(OTHER_WORDS, lower) ? OTHER_WORDS[lower] : undefined
        const isBetween = !BETWEEN.includes(lower) || /[\w$"'`\])}]\s+$/.test(line.slice(0, item.column - 1))
        if (other?.[0].test(rest) && isBetween) return { message: other[1](item.word), place: where }
        const meant = 'isOtherOnly' in item ? undefined : findMeant(item.word, rest)
        if (!meant) continue
        return meant === item.word.toLowerCase()
            ? { message: `JavaScript writes ${meant} in small letters only.`, place: where }
            : { message: `JavaScript does not know the word ${item.word}. Did you mean ${meant}?`, place: where }
    }
    return null
}

const OPENERS: Record<string, string> = { ')': '(', '}': '{', ']': '[' }

// A closing bracket that nothing opens: `console.log(1))`, a } too many.
const readStray = ({ code, place, at }: Stop): Slip | null => {
    const opener = OPENERS[at[0]] as string | undefined
    if (!opener || findOpenBracket(code, opener, place)) return null
    return { message: `This ${at[0]} has no ${opener} that opens it. Take it out, or add the ${opener}.` }
}

const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1)

// The parser wanted the line to end here. Why it does not: a name in two words, or two
// commands on one line.
const readLineEnd = ({ raw, before, at }: Stop): Slip | null => {
    if (!raw.startsWith("';' expected")) return null
    const name = /\b(?:let|const|var)\s+([\w$]+)\s*$/.exec(before)?.[1]
    const next = /^-?\s*([A-Za-z_$][\w$]*)/.exec(at)?.[1]
    if (name && at.startsWith('==')) return { message: `To give ${name} a value, write one =.` }
    if (name && at.startsWith('-') && next) return { message: `A name cannot have a - in it. Write it as one word: ${name}${capitalize(next)}.` }
    // `let first name = …` is a name in two words. `let total price * 2` has lost its =.
    if (name && next && /^[A-Za-z_$][\w$]*\s*=(?!=)/.test(at)) return { message: `A name is one word, with no space in it: ${name}${capitalize(next)}.` }
    if (name && /^[\w$"'`[{(-]/.test(at)) return { message: `A = is missing between the name ${name} and its value.` }
    // 'it's': the text ends at the quote in the middle
    const quote = /(['"])[^'"]*\1$/.exec(before)?.[1]
    if (quote && /^[A-Za-z]/.test(at) && at.includes(quote)) {
        const other = quote === "'" ? '"' : "'"
        return { message: `The text ends at its second ${quote}. To have a ${quote} inside the text, put ${other} ${other} around it.` }
    }
    const starts = /^(let|const|var|function|if|for|while|do|return|class|switch|try|throw)\b/.exec(at)?.[1]
    // `f()g()`: a second call right after the first
    const word = starts ?? (/[)\]]\s*$/.test(before) && /^[A-Za-z_$][\w$]*\s*(?:[.(]|=(?!>))/.test(at) ? next : undefined)
    if (word && before.trim()) return { message: `Two commands stand on one line. Start a new line before ${word}.` }
    return null
}

// The parser wanted a value here. What stands there in its place: a word that needs another
// one before it, or an operator typed in two parts.
const readNoValue = ({ raw, before, at }: Stop): Slip | null => {
    if (!raw.startsWith('invalid expression')) return null
    if (/^else\b/.test(at)) return { message: 'else needs an if with its code right before it.' }
    const inSwitch = /^(case|default)\b/.exec(at)?.[1]
    if (inSwitch) return { message: `${inSwitch} only works inside the { } of a switch.` }
    const afterTry = /^(catch|finally)\b/.exec(at)?.[1]
    if (afterTry) return { message: `${afterTry} needs a try { } right before it.` }
    if (at.startsWith('>') && /=\s+$/.test(before)) return { message: 'An arrow is written => with no space inside.' }
    if (at.startsWith('=') && /=\s+$/.test(before)) return { message: 'Two = with a space between them. Write = to give a value, or === to compare.' }
    return null
}

const READERS = [readWord, readStray, readLineEnd, readNoValue]

// The slip at the place where the parser stopped, when it is one of the known ones.
export const findSlip = (raw: string, code: string, place: Place): Slip | null => {
    const line = code.split('\n')[place.line - 1] as string | undefined
    if (line === undefined) return null
    const stop: Stop = { raw, code, place, before: line.slice(0, place.column - 1), at: line.slice(place.column - 1) }
    for (const read of READERS) {
        const slip = read(stop)
        if (slip) return slip
    }
    return null
}

// What stands between two brackets that are both there, where the parser wanted the closing
// one: most often the next part, with its comma left out.
export const readInside = (raw: string, code: string, place: Place, open: string, closer: string): Slip => {
    const lines = code.split('\n')
    const at = (lines[place.line - 1] ?? '').slice(place.column - 1)
    const before = [...lines.slice(0, place.line - 1), (lines[place.line - 1] ?? '').slice(0, place.column - 1)].join('\n').trimEnd()
    if (at.startsWith(';')) return { message: `A ; cannot stand inside ${open} ${closer}. Put a , between the parts.` }
    const isList = /object literal|array literal|function call|parameter list/.test(raw)
    if (isList && /[\w$"'`\])}]$/.test(before) && /^[\w$"'`[({]/.test(at)) {
        // The next part starts a line: the comma belongs at the end of the part above it.
        const above = before.split('\n')
        if (above.length < place.line) return { message: 'A , is missing at the end of this line.', place: { line: above.length, column: above[above.length - 1].length + 1 } }
        // Two values of a call or a list can also be meant as one: "Total: " + total.
        return { message: /object literal|parameter list/.test(raw) ? 'A , is missing before this.' : 'Two values stand side by side here. Put a , between them, or a sign like +.' }
    }
    return { message: 'The computer did not expect this here. Something may be missing just before it.' }
}
