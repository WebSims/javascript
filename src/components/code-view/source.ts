import * as ESTree from 'estree'

// Small helpers about the source text. Every part draws its own slice of the source,
// so the code always reads exactly as written.

export type Range = [number, number]

export type RangedNode = ESTree.Node & { range: Range }

export const keyOf = (range: Range) => `${range[0]}:${range[1]}`

export const isInside = (inner: Range, outer: Range) => inner[0] >= outer[0] && inner[1] <= outer[1]

export const isSameRange = (a: Range | undefined, b: Range | undefined) => Boolean(a && b && a[0] === b[0] && a[1] === b[1])

// How far a position is from the start of its line.
export const columnOf = (code: string, position: number) => position - (code.lastIndexOf('\n', position - 1) + 1)

// How far the line that holds `position` is indented.
export const indentOf = (code: string, position: number) => {
    const start = code.lastIndexOf('\n', position - 1) + 1
    return code.slice(start).length - code.slice(start).replace(/^[ \t]+/, '').length
}

// Removes `column` spaces after every line break, so a part cut out of the middle of the code
// lines up as if it started at the left edge.
export const dedent = (text: string, column: number) => {
    if (column <= 0) return text
    return text.replace(/\n[ \t]*/g, indent => '\n' + indent.slice(1 + Math.min(column, indent.length - 1)))
}

// Where a position shows on screen, in characters from the left edge, when the code on screen
// starts at `rootStart` and later lines move left by `column` (see `dedent`).
export const getScreenColumn = (code: string, position: number, rootStart: number, column: number) => {
    const isOnFirstLine = !code.slice(rootStart, position).includes('\n')
    return isOnFirstLine ? columnOf(code, position) - columnOf(code, rootStart) : columnOf(code, position) - column
}

// The screen column of the least indented line of a range.
export const getLeftColumn = (code: string, range: Range, rootStart: number, column: number) => {
    const lines = code.slice(range[0], range[1]).split('\n').slice(1).filter(line => line.trim() !== '')
    const starts = lines.map(line => line.length - line.trimStart().length - column)
    return Math.min(getScreenColumn(code, range[0], rootStart, column), ...starts)
}

export const KEYWORDS = new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
    'do', 'else', 'extends', 'finally', 'for', 'function', 'get', 'if', 'in', 'instanceof', 'let', 'new', 'of',
    'return', 'set', 'static', 'switch', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
])

export type GapPiece = {
    text: string
    kind: 'keyword' | 'comment' | 'plain'
}

// The text between the parts of a node holds only keywords, signs, spaces and comments.
// Splits it so each can get its own color.
export const tokenizeGap = (text: string): GapPiece[] => {
    const pieces: GapPiece[] = []
    const push = (piece: GapPiece) => {
        const last = pieces[pieces.length - 1]
        if (last && last.kind === piece.kind && piece.kind === 'plain') last.text += piece.text
        else pieces.push(piece)
    }
    const pattern = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_$][\w$]*/g
    let cursor = 0
    for (const match of text.matchAll(pattern)) {
        const index = match.index ?? 0
        if (index > cursor) push({ text: text.slice(cursor, index), kind: 'plain' })
        const word = match[0]
        const kind = word.startsWith('/') ? 'comment' : KEYWORDS.has(word) ? 'keyword' : 'plain'
        push({ text: word, kind })
        cursor = index + word.length
    }
    if (cursor < text.length) push({ text: text.slice(cursor), kind: 'plain' })
    return pieces
}

// Cuts a range where `mark` starts and ends, and says which pieces are inside `mark`.
export const splitByMark = (range: Range, mark: Range | null): { range: Range, isMarked: boolean }[] => {
    if (!mark || mark[1] <= range[0] || mark[0] >= range[1]) return [{ range, isMarked: false }]
    const cuts = [range[0], Math.max(range[0], mark[0]), Math.min(range[1], mark[1]), range[1]]
    const pieces: { range: Range, isMarked: boolean }[] = []
    for (let index = 0; index < cuts.length - 1; index++) {
        const piece: Range = [cuts[index], cuts[index + 1]]
        if (piece[1] > piece[0]) pieces.push({ range: piece, isMarked: index === 1 })
    }
    return pieces
}

// Every node under `root`, in the order they are written. Used to find a node by its range.
export const collectNodes = (root: RangedNode): RangedNode[] => {
    const nodes: RangedNode[] = []
    const visit = (value: unknown) => {
        if (Array.isArray(value)) {
            value.forEach(visit)
            return
        }
        if (!value || typeof value !== 'object') return
        const node = value as RangedNode
        if (typeof node.type !== 'string' || !Array.isArray(node.range)) return
        nodes.push(node)
        for (const [key, child] of Object.entries(node)) {
            if (key === 'parent' || key === 'loc' || key === 'range' || key === 'tokens' || key === 'comments') continue
            visit(child)
        }
    }
    visit(root)
    return nodes.sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1])
}
