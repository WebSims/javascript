// Syntax colors for every place that shows code: the editor, code mode, the run view and the
// cheat sheet. One reader splits the code into words, and one set of quiet colors paints them,
// so code looks the same wherever it stands. Light on purpose: this file loads with every page,
// so it reads the code itself instead of asking the engine or the editor.

export type InkKind = 'keyword' | 'name' | 'function' | 'string' | 'number' | 'literal' | 'comment' | 'sign' | 'space'

export type Ink = {
    start: number
    end: number
    kind: InkKind
}

export type InkPiece = {
    text: string
    kind: InkKind
}

// Tailwind classes of each kind. The colors live in index.css (`--color-code-*`), where the
// editor reads them too.
export const INK_CLASS: Record<InkKind, string> = {
    keyword: 'text-code-keyword',
    name: '',
    function: 'text-code-function',
    string: 'text-code-string',
    number: 'text-code-number',
    literal: 'text-code-literal',
    comment: 'italic text-code-comment',
    sign: 'text-code-sign',
    space: '',
}

const KEYWORDS = new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
    'do', 'else', 'export', 'extends', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
    'new', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void', 'while',
    'with', 'yield',
])

const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity'])

// After one of these words a `/` starts a regular expression, not a division.
const BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await'])

const isNameStart = (char: string) => /[A-Za-z_$\u00c0-\uffff]/.test(char)
const isNamePart = (char: string) => /[\w$\u00c0-\uffff]/.test(char)

// The end of a quoted text that starts at `start`. Stops at the end of the line when the quote
// is never closed, as JavaScript does.
const endOfQuote = (code: string, start: number) => {
    const quote = code[start]
    let index = start + 1
    while (index < code.length && code[index] !== quote && code[index] !== '\n') index += code[index] === '\\' ? 2 : 1
    return Math.min(code.length, index + 1)
}

const endOfRegex = (code: string, start: number) => {
    let index = start + 1
    let inClass = false
    while (index < code.length && code[index] !== '\n') {
        const char = code[index]
        if (char === '\\') index++
        else if (char === '[') inClass = true
        else if (char === ']') inClass = false
        else if (char === '/' && !inClass) break
        index++
    }
    index++
    while (index < code.length && /[a-z]/.test(code[index])) index++
    return Math.min(code.length, index)
}

const readInk = (code: string): Ink[] => {
    const inks: Ink[] = []
    // how deep in `${ }` each open template text is, so its closing } goes back to the text
    const templates: number[] = []
    let braces = 0
    let index = 0
    const push = (start: number, end: number, kind: InkKind) => {
        const last = inks[inks.length - 1]
        if (last && last.kind === kind && last.end === start && (kind === 'sign' || kind === 'space' || kind === 'string')) last.end = end
        else inks.push({ start, end, kind })
    }
    // The last word or sign that was not a space or a comment: it tells a regex from a division.
    const lastSolid = () => {
        for (let at = inks.length - 1; at >= 0; at--) {
            if (inks[at].kind !== 'space' && inks[at].kind !== 'comment') return inks[at]
        }
        return null
    }
    const isRegexPlace = () => {
        const last = lastSolid()
        if (!last) return true
        const text = code.slice(last.start, last.end)
        if (last.kind === 'keyword') return BEFORE_REGEX.has(text)
        if (last.kind === 'sign') return !/[)\]}]$/.test(text)
        return false
    }
    // Reads the text part of a template from `start` (its ` or the } that ends a `${`) to its
    // end or to the next `${`. `from` is where its letters start.
    const readTemplate = (start: number, from = start + 1) => {
        let at = from
        while (at < code.length && code[at] !== '`') {
            if (code[at] === '\\') at += 2
            else if (code[at] === '$' && code[at + 1] === '{') {
                push(start, at + 2, 'string')
                templates.push(braces)
                braces++
                return at + 2
            } else at++
        }
        const end = Math.min(code.length, at + 1)
        push(start, end, 'string')
        return end
    }

    while (index < code.length) {
        const char = code[index]
        const next = code[index + 1]
        if (/\s/.test(char)) {
            let end = index + 1
            while (end < code.length && /\s/.test(code[end])) end++
            push(index, end, 'space')
            index = end
        } else if (char === '/' && next === '/') {
            const end = code.indexOf('\n', index)
            push(index, end < 0 ? code.length : end, 'comment')
            index = end < 0 ? code.length : end
        } else if (char === '/' && next === '*') {
            const end = code.indexOf('*/', index + 2)
            push(index, end < 0 ? code.length : end + 2, 'comment')
            index = end < 0 ? code.length : end + 2
        } else if (char === '\'' || char === '"') {
            const end = endOfQuote(code, index)
            push(index, end, 'string')
            index = end
        } else if (char === '`') {
            index = readTemplate(index, index + 1)
        } else if (char === '}' && templates.length > 0 && templates[templates.length - 1] === braces - 1) {
            templates.pop()
            braces--
            index = readTemplate(index, index + 1)
        } else if (char === '/' && isRegexPlace()) {
            const end = endOfRegex(code, index)
            push(index, end, 'string')
            index = end
        } else if (/[0-9]/.test(char) || (char === '.' && next !== undefined && /[0-9]/.test(next))) {
            const match = /^(0[xob][\da-f_]+n?|(\d[\d_]*)?\.?[\d_]*(e[+-]?\d+)?n?)/i.exec(code.slice(index))
            const end = index + Math.max(1, match?.[0].length ?? 1)
            push(index, end, 'number')
            index = end
        } else if (isNameStart(char) || char === '#') {
            let end = index + 1
            while (end < code.length && isNamePart(code[end])) end++
            const word = code.slice(index, end)
            const before = lastSolid()
            const afterDot = !!before && before.kind === 'sign' && /\.$/.test(code.slice(before.start, before.end)) && !/\.\.\.$/.test(code.slice(before.start, before.end))
            let after = end
            while (after < code.length && /[ \t]/.test(code[after])) after++
            // `get` and `set` are keywords only in front of the name of a getter or setter
            const isAccessor = (word === 'get' || word === 'set') && after > end && isNameStart(code[after] ?? '')
            const kind: InkKind = !afterDot && (KEYWORDS.has(word) || isAccessor)
                ? 'keyword'
                : !afterDot && LITERALS.has(word)
                    ? 'literal'
                    : code[after] === '(' || (code[after] === '`' && !afterDot)
                        ? 'function'
                        : 'name'
            push(index, end, kind)
            index = end
        } else {
            if (char === '{') braces++
            else if (char === '}') braces = Math.max(0, braces - 1)
            push(index, index + 1, 'sign')
            index++
        }
    }
    return inks
}

// The code of the run view is read again and again, a piece at a time. Keep the last few reads.
const kept = new Map<string, Ink[]>()
const KEEP = 24

export const inkCode = (code: string): Ink[] => {
    const known = kept.get(code)
    if (known) return known
    const inks = readInk(code)
    kept.set(code, inks)
    if (kept.size > KEEP) kept.delete(kept.keys().next().value as string)
    return inks
}

// The colored pieces of `code` from `start` to `end`. A word cut by the edges keeps its color.
export const inkRange = (code: string, start = 0, end = code.length): InkPiece[] => {
    const pieces: InkPiece[] = []
    for (const ink of inkCode(code)) {
        if (ink.end <= start) continue
        if (ink.start >= end) break
        pieces.push({ text: code.slice(Math.max(start, ink.start), Math.min(end, ink.end)), kind: ink.kind })
    }
    return pieces
}
