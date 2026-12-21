// Turns a text of the page into what the voice says. The texts are full of code: `fib(n - 1)`,
// `i <= 3`, `cat.name`. A voice can't read those signs, so each one is written out the way a
// teacher reads code aloud: "fib of n minus 1", "i less than or equal to 3", "cat dot name".

// A piece of code that is one sign and nothing else is called by its name.
const SIGN_NAMES: Record<string, string> = {
    '=': 'the equals sign',
    '+': 'the plus sign',
    '-': 'the minus sign',
    '*': 'the star',
    '/': 'the slash',
    '%': 'the percent sign',
    '<': 'the less than sign',
    '>': 'the greater than sign',
    '<=': 'less than or equal to',
    '>=': 'greater than or equal to',
    '===': 'triple equals',
    '!==': 'not equals',
    '==': 'double equals',
    '!=': 'not equals',
    '&&': 'the and sign',
    '||': 'the or sign',
    '!': 'not',
    '++': 'plus plus',
    '--': 'minus minus',
    '=>': 'the arrow',
    '[]': 'square brackets',
    '{}': 'curly braces',
    '()': 'round brackets',
    // texts say "the `{`" and "its `}`", so these come without "the"
    '{': 'opening brace',
    '}': 'closing brace',
}

// A sign that a sentence talks about, as in "the && skips the right side", is called by its name.
const SIGNS_TALKED_ABOUT: Record<string, string> = {
    '&&': 'and sign',
    '||': 'or sign',
    '??': 'double question mark',
    '?': 'question mark',
}

// Signs that are read as words wherever they stand. The longest come first.
const SIGN_WORDS: [RegExp, string][] = [
    [/\?\?/g, ' or else '],
    [/===|==/g, ' equals '],
    [/!==|!=/g, ' is not equal to '],
    [/=>/g, ' arrow '],
    [/<=/g, ' less than or equal to '],
    [/>=/g, ' greater than or equal to '],
    [/&&/g, ' and '],
    [/\|\|/g, ' or '],
    [/\*\*/g, ' to the power of '],
    [/\+\+/g, ' plus plus '],
    [/--/g, ' minus minus '],
    [/\+=/g, ' plus equals '],
    [/-=/g, ' minus equals '],
    [/\*=/g, ' times equals '],
    [/\/=/g, ' divided by equals '],
    [/</g, ' less than '],
    [/>/g, ' greater than '],
    [/=/g, ' equals '],
    [/\+/g, ' plus '],
    [/\*/g, ' times '],
    [/\//g, ' divided by '],
    [/%/g, ' remainder '],
    // "not" in front of a name. The "!" that ends a sentence stays.
    [/(?<![\w)\]])!(?=[\w(])/g, ' not '],
    // A minus between two things, or in front of a number. The hyphen of "one-time" stays.
    [/ - /g, ' minus '],
    [/(?<=[\w)\]])-(?=\d)|(?<=\d)-(?=\w)/g, ' minus '],
    [/(?<![\w)\]])-(?=[\d.])/g, ' minus '],
]

// Words of the language that are followed by round brackets without being called.
const KEYWORDS = 'if|for|while|switch|catch|function|return|typeof|else|do'

const sayCode = (code: string) => {
    let said = code
        // "the { } block" is just a block. A lone pair of brackets is something empty.
        .replace(/the \{\s*\} block/g, 'the block')
        .replace(/\[\s*\]/g, ' an empty list ')
        .replace(/…/g, ' and more ')
        // `hi ${name}` is "hi name"
        .replace(/\$\{/g, ' ')
        .replace(/\{\s*\}/g, ' ')
        // text is said without its quotes. The apostrophe of "let's" stays.
        .replace(/""|(?<![A-Za-z])''(?![A-Za-z])/g, ' empty text ')
        .replace(/"([^"]*)"/g, '$1')
        .replace(/(?<![A-Za-z])'([^']*)'(?![A-Za-z])/g, '$1')

    said = said.replace(/\b([Tt]he) (&&|\|\||\?\?|\?)(?= )/g, (_, the: string, sign: string) => `${the} ${SIGNS_TALKED_ABOUT[sign]}`)
    for (const [sign, words] of SIGN_WORDS) said = said.replace(sign, words)

    return said
        // if (question) is "if question", not a call
        .replace(new RegExp(`\\b(${KEYWORDS})\\s*\\(`, 'g'), '$1 ')
        // fib() is "fib", fib(3) is "fib of 3", scores[0] is "scores at 0"
        .replace(/(?<=[\w\]])\(\s*\)/g, '')
        .replace(/(?<=[\w\]])\(/g, ' of ')
        .replace(/(?<=[\w\])])\[/g, ' at ')
        // cat.name is "cat dot name". The dot that ends a sentence stays, and so does 3.14.
        .replace(/(?<=[\w\])])\.(?=[A-Za-z_$])/g, ' dot ')
        .replace(/(?<![\w.])\.(?=[A-Za-z_$])/g, ' dot ')
        .replace(/[(){}[\]`]/g, ' ')
        .replace(/;/g, ', ')
        // totalPrice and total_price are two words
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
}

const tidy = (text: string) => text
    .replace(/"/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.!?:])/g, '$1')
    .replace(/,(?:\s*,)+/g, ',')
    .trim()

// The pieces of a text, with its marks taken off: `code` and **key words**.
const readMarks = (text: string) => text
    .split(/(`[^`]+`)/)
    .map((piece, index, pieces) => {
        const isCode = piece.startsWith('`') && piece.length > 2
        if (isCode) {
            const code = piece.slice(1, -1).trim()
            return ` ${SIGN_NAMES[code.replace(/\s+/g, '')] ?? sayCode(code)} `
        }
        // pieces of code that stand side by side are a list
        if (piece.trim() === '' && index > 0 && index < pieces.length - 1) return ', '
        return sayCode(piece.replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '$1'))
    })
    .join('')

// No sentence is longer than this many letters: the voice can only say so much in one breath.
const LONGEST = 280

const cut = (sentence: string): string[] => {
    if (sentence.length <= LONGEST) return [sentence]
    const middle = sentence.length / 2
    const commas = [...sentence.matchAll(/[,:] /g)].map(match => match.index + 1)
    const spaces = [...sentence.matchAll(/ /g)].map(match => match.index)
    const places = commas.length > 0 ? commas : spaces
    if (places.length === 0) return [sentence]
    const at = places.reduce((best, place) => Math.abs(place - middle) < Math.abs(best - middle) ? place : best)
    return [...cut(sentence.slice(0, at).trim()), ...cut(sentence.slice(at).trim())]
}

// What the voice says for a text, one sentence at a time. Each sentence is made on its own, so
// the first one is heard while the next ones are still being made, and a sentence that comes
// back ("Look up n in memory.") is made only once.
export const toSpoken = (text: string): string[] =>
    tidy(readMarks(text))
        .split(/(?<=[.!?])\s+/)
        .flatMap(cut)
        .map(sentence => sentence.trim())
        .filter(sentence => /[A-Za-z0-9]/.test(sentence))
