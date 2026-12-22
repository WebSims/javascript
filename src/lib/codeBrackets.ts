// The brackets of a piece of code: which one is still open at a place, and whether one is
// ever closed. A mistake in the code is often a bracket that has lost its partner.

// A place in the code, both counted from 1.
export type Place = { line: number, column: number }

type Bracket = { char: string, place: Place }

const PARTNERS: Record<string, string> = { '(': ')', '{': '}', '[': ']' }

// Every bracket of the code, in order. Texts and comments are skipped: a bracket in them
// opens nothing.
const scanBrackets = (code: string): Bracket[] => {
    const brackets: Bracket[] = []
    let line = 1
    let column = 1
    for (let i = 0; i < code.length; i++) {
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
        if ('(){}[]'.includes(char)) brackets.push({ char, place })
        if (char === '\n') {
            line++
            column = 1
        } else {
            column++
        }
    }
    return brackets
}

const isBefore = (a: Place, b: Place) => a.line < b.line || (a.line === b.line && a.column < b.column)

// The bracket that is still open at `stop`, found by reading the code up to that place. It is
// used when the parser does not say where the bracket is. null when no such bracket is open.
export const findOpenBracket = (code: string, open: string, stop: Place): Place | null => {
    const stack: Bracket[] = []
    for (const bracket of scanBrackets(code)) {
        if (!isBefore(bracket.place, stop)) break
        if (bracket.char in PARTNERS) stack.push(bracket)
        else stack.pop()
    }
    for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].char === open) return stack[i].place
    }
    return null
}

// Whether the bracket at `open` meets its own partner further down. Then the bracket is fine,
// and what the parser tripped over stands between the two.
export const isClosed = (code: string, open: Place): boolean => {
    let opener: string | null = null
    let depth = 0
    for (const bracket of scanBrackets(code)) {
        if (opener === null) {
            if (bracket.place.line === open.line && bracket.place.column === open.column) {
                opener = bracket.char
                depth = 1
            }
            continue
        }
        depth += bracket.char in PARTNERS ? 1 : -1
        if (depth === 0) return bracket.char === PARTNERS[opener]
    }
    return false
}
