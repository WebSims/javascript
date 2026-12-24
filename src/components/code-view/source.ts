import * as ESTree from 'estree'

// Small helpers about the source text. Every part draws its own slice of the source,
// so the code always reads exactly as written.

export type Range = [number, number]

export type RangedNode = ESTree.Node & { range: Range }

export const keyOf = (range: Range) => `${range[0]}:${range[1]}`

export const isInside = (inner: Range, outer: Range) => inner[0] >= outer[0] && inner[1] <= outer[1]

export const isSameRange = (a: Range | undefined, b: Range | undefined) => Boolean(a && b && a[0] === b[0] && a[1] === b[1])

// Spaces and line breaks inside a line of parts shrink to one space: the layout comes from
// the parts themselves, not from how the source was typed.
export const collapseSpaces = (text: string) => text.replace(/\s+/g, ' ')

export type BodyRow =
    | { kind: 'statement', node: RangedNode, trailing: string }
    | { kind: 'comment', text: string }
    | { kind: 'blank' }

// The rows of a list of statements (a program or the inside of { }): one per statement, plus
// the comments and the empty lines between them as written. A comment at the end of a
// statement's line stays on its row.
export const toBodyRows = (code: string, range: Range, statements: RangedNode[]): BodyRow[] => {
    const rows: BodyRow[] = []
    const addGap = (text: string) => {
        let rest = text
        const last = rows[rows.length - 1]
        if (last?.kind === 'statement') {
            const lineEnd = rest.indexOf('\n')
            const sameLine = lineEnd === -1 ? rest : rest.slice(0, lineEnd)
            if (sameLine.trim()) last.trailing = sameLine.trim()
            rest = lineEnd === -1 ? '' : rest.slice(lineEnd + 1)
        }
        const lines = rest.split('\n')
        lines.forEach((line, index) => {
            const text = line.trim()
            const previous = rows[rows.length - 1]
            if (text) rows.push({ kind: 'comment', text })
            else if (index < lines.length - 1 && previous && previous.kind !== 'blank') rows.push({ kind: 'blank' })
        })
    }

    let cursor = range[0]
    for (const node of statements) {
        if (node.range[0] < cursor) continue
        addGap(code.slice(cursor, node.range[0]))
        rows.push({ kind: 'statement', node, trailing: '' })
        cursor = node.range[1]
    }
    addGap(code.slice(cursor, range[1]))
    while (rows[rows.length - 1]?.kind === 'blank') rows.pop()
    return rows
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
