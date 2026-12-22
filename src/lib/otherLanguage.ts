import type { Place } from '@/lib/codeBrackets'

// A newcomer brings what they have: the file of a web page, a Python lesson, a style sheet,
// or the plain words they want to see on the screen. The parser then stops at some sign in the middle and says something true and
// useless about it. When the code as a whole is another language, saying so is the help.
// Only code that does not parse is read here, so JavaScript that works is never called
// another language.

export type OtherLanguage = {
    message: string
    // the first line that gave it away
    place: Place
}

const ONLY = 'The playground runs JavaScript only.'

// Tags that open a page or stand at the start of one.
const TAG = /^\s*<(!doctype\b|\/?(html|head|body|script|style|title|meta|link|div|span|p|h[1-6]|a|ul|ol|li|button|input|form|img|table|section|nav|main|header|footer)\b)/i

// Lines only Python has. A single `if (x):` is a slip of the hand in JavaScript too, so one
// block line with a colon is not enough.
const PYTHON_SURE = /^\s*(def\s+\w+\s*\(.*\)\s*(->.*)?:|elif\b.*:|class\s+\w+(\(.*\))?:|from\s+\w+(\.\w+)*\s+import\b|print\s+["'])/
const PYTHON_BLOCK = /^\s*(if|while|for|else|try|except|with)\b[^{]*:\s*(#.*)?$/

// `int count = 0` alone is a slip that has its own words (codeSlips.ts): only the frame of a
// Java program is read here.
const JAVA = /^\s*(public|private|protected)\s+(static\s+)?(final\s+)?(class|void|int|String|double|boolean)\b/
const C = /^\s*#\s*include\b|^\s*using\s+namespace\b|^\s*int\s+main\s*\(/

// `h1 {` or `.card, #top {` on a line of its own, then `color: red;`
const CSS_OPEN = /^\s*(@media\b.*|(?!(else|do|try|finally)\b)[.#*]?[\w-]+([\s,>+~:.#]+[\w-]+)*)\s*\{\s*$/
const CSS_RULE = /^\s*(color|background(-color)?|margin(-\w+)?|padding(-\w+)?|font(-\w+)?|display|width|height|border(-\w+)?|text-align)\s*:\s*[^;{}]+;?\s*$/

// A sentence: words with spaces between them, and none of the signs code is made of.
const WORDS = /^\s*[A-Za-z][A-Za-z']*([ ,]+[A-Za-z0-9']+)+[.!?]*\s*$/
// A line that starts with one of these is JavaScript with something left out: it has words
// of its own (codeSlips.ts).
const STARTS = /^\s*(let|const|var|function|class|return|if|else|for|while|do|switch|case|new|typeof|throw|await|async|import|export|delete|void|yield|print|def|int|float|double|string|bool|boolean|char)\b/

const findLine = (lines: string[], test: (line: string, index: number) => boolean): Place | null => {
    const index = lines.findIndex(test)
    if (index === -1) return null
    return { line: index + 1, column: lines[index].length - lines[index].trimStart().length + 1 }
}

// Which other language the code is written in, when it plainly is one. null for JavaScript
// with a mistake in it.
export const findOtherLanguage = (code: string): OtherLanguage | null => {
    const lines = code.split('\n')
    const first = lines.findIndex(line => line.trim() !== '')
    if (first === -1) return null

    // A page: its first line is a tag, or it has the tags only a whole page has. A tag further
    // down may be JSX inside JavaScript.
    const page = TAG.test(lines[first]) ? findLine(lines, (_, index) => index === first) : findLine(lines, line => /^\s*<(!doctype|html|\/?script)\b/i.test(line))
    if (page) {
        const hasScript = lines.some(line => /<\/?script\b/i.test(line))
        return {
            message: hasScript
                ? `This looks like the file of a web page (HTML). ${ONLY} Keep the lines between <script> and </script>, and take the rest out.`
                : `This looks like HTML, the language that builds a web page. ${ONLY}`,
            place: page,
        }
    }

    // Plain words on every line: the first thing many newcomers type is what they want to see.
    const written = lines.filter(line => line.trim() !== '')
    if (written.every(line => WORDS.test(line) && !STARTS.test(line))) {
        const words = lines[first].trim()
        const shown = words.length <= 40 ? words : 'Hello'
        return {
            message: `This reads as plain words, not as code. To show a text, put it in quotes inside console.log: console.log("${shown}")`,
            place: { line: first + 1, column: lines[first].length - lines[first].trimStart().length + 1 },
        }
    }

    const c = findLine(lines, line => C.test(line))
    if (c) return { message: `This looks like C or C++, another programming language. ${ONLY}`, place: c }

    const java = findLine(lines, line => JAVA.test(line))
    if (java) return { message: `This looks like Java. In spite of the name, JavaScript is another language. ${ONLY}`, place: java }

    const isPython = lines.some(line => PYTHON_SURE.test(line)) || lines.filter(line => PYTHON_BLOCK.test(line)).length >= 2
    const python = isPython ? findLine(lines, line => PYTHON_SURE.test(line) || PYTHON_BLOCK.test(line)) : null
    if (python) {
        return {
            message: `This looks like Python, another programming language. ${ONLY} Here a block stands between { and }, and a function starts with the word function.`,
            place: python,
        }
    }

    const css = findLine(lines, (line, index) => CSS_OPEN.test(line) && CSS_RULE.test(lines[index + 1] ?? ''))
    if (css) return { message: `This looks like CSS, the language that styles a web page. ${ONLY}`, place: css }

    return null
}
