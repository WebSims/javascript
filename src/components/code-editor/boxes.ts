// Draws the parts of the code on the text of the editor itself: every part is a mark on its own
// letters, and the marks keep room between them, so the boxes nest without touching. The text
// stays the learner's: only the space around it changes.
import { Prec, StateEffect, StateField, type ChangeDesc, type EditorState, type Extension, type Range as Placed, type Text } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import type { Outline, OutlinePart } from '@/components/code-view/outline'
import type { Range } from '@/components/code-view/source'

const BOLD = ['declaration', 'parameter', 'function-name', 'class-name']

export const isFill = ({ look }: OutlinePart) => look === 'expression' || look === 'call'

type Lines = { first: number, last: number }

// How many boxes stand around each other at the first and at the last line of every part, and at
// most on each line. A line is as tall as its boxes need.
const readLevels = (parts: OutlinePart[], lines: Lines[]) => {
    const ends = parts.map(() => ({ first: 0, last: 0 }))
    const byLine = new Map<number, number>()
    for (let index = parts.length - 1; index >= 0; index--) {
        const { first, last } = lines[index]
        const end = ends[index]
        if (isFill(parts[index])) {
            end.first++
            end.last++
        }
        byLine.set(first, Math.max(byLine.get(first) ?? 0, end.first))
        byLine.set(last, Math.max(byLine.get(last) ?? 0, end.last))
        const { parent } = parts[index]
        if (parent === null) continue
        const around = lines[parent]
        for (const [line, level] of [[first, end.first], [last, end.last]]) {
            if (line === around.first) ends[parent].first = Math.max(ends[parent].first, level)
            if (line === around.last) ends[parent].last = Math.max(ends[parent].last, level)
        }
    }
    return { ends, byLine }
}

type Drawing = {
    // One set for each depth, the deepest first. Marks that cover the same letters would nest in
    // any order within one set; of two sets, the editor puts the first one inside the other.
    marks: DecorationSet[]
    rows: DecorationSet
}

const draw = ({ parts, signs }: Outline, doc: Text): Drawing => {
    const lines = parts.map(({ range }) => ({ first: doc.lineAt(range[0]).number, last: doc.lineAt(range[1]).number }))
    const { ends, byLine } = readLevels(parts, lines)
    const byDepth: Placed<Decoration>[][] = []
    const add = (depth: number, [from, to]: Range, attributes: Record<string, string>) => {
        if (from < to) (byDepth[depth] ??= []).push(Decoration.mark({ attributes, inclusive: true }).range(from, to))
    }
    const depths: number[] = []
    for (const { parent } of parts) depths.push(parent === null ? 0 : depths[parent] + 1)
    const deepest = Math.max(...depths) + 1

    parts.forEach((part, index) => {
        if (part.isContents || part.type === 'Program') return
        const { range } = part
        const { first, last } = lines[index]
        const around = part.parent === null ? null : parts[part.parent]
        const names = ['code-part']
        if (part.look === 'leaf') names.push('code-word')
        if (part.look === 'leaf' && part.role && BOLD.includes(part.role)) names.push('font-semibold')
        if (isFill(part)) names.push(first === last ? 'code-fill' : 'code-open')
        if (isFill(part) && first === last && part.look === 'call') names.push('code-call')
        for (let number = first; number <= last; number++) {
            const line = doc.line(number)
            const indent = line.text.length - line.text.trimStart().length
            // the spaces before a line are no part of anything, so nothing lights up on them
            const from = number === first ? range[0] : line.from + indent
            const to = number === last ? range[1] : line.from + line.text.trimEnd().length
            const edges = [
                ...(number === first ? ['is-start', ...(around && around.range[0] === range[0] ? [] : ['has-before'])] : []),
                ...(number === last ? ['is-end', ...(around && around.range[1] === range[1] ? [] : ['has-after'])] : []),
            ]
            add(depths[index], [from, to], {
                class: [...names, ...edges].join(' '),
                'data-part': String(index),
                ...(part.look === 'leaf' ? { 'data-sign': String(index) } : {}),
                ...(isFill(part) && first === last ? { style: `--level: ${ends[index].first}` } : {}),
            })
        }
    })
    for (const { range, owner } of signs) {
        if (owner === null || parts[owner].look !== 'leaf') add(deepest, range, { 'data-sign': String(owner ?? '') })
    }

    const rows = [...byLine]
        .filter(([, level]) => level > 0)
        .map(([number, level]) => Decoration.line({ attributes: { style: `--levels: ${level}` } }).range(doc.line(number).from))
    const marks = byDepth.filter(Boolean).reverse().map(placed => Decoration.set(placed, true))
    return { marks, rows: Decoration.set(rows, true) }
}

export const setOutline = StateEffect.define<Outline>()

type Boxes = Drawing & {
    outline: Outline
    // What was typed since the outline was read. Until the next one comes, the boxes move along
    // with their letters and stay as they were.
    since: ChangeDesc | null
}

const boxesField = StateField.define<Boxes | null>({
    create: () => null,
    update: (boxes, transaction) => {
        for (const effect of transaction.effects) {
            // an outline of other code than this would put the boxes in the wrong places
            if (effect.is(setOutline) && effect.value.code === transaction.newDoc.toString()) {
                return { outline: effect.value, ...draw(effect.value, transaction.newDoc), since: null }
            }
        }
        if (!boxes || !transaction.docChanged) return boxes
        const { changes } = transaction
        return {
            outline: boxes.outline,
            marks: boxes.marks.map(set => set.map(changes)),
            rows: boxes.rows.map(changes),
            since: boxes.since ? boxes.since.composeDesc(changes.desc) : changes.desc,
        }
    },
    provide: field => [
        EditorView.decorations.computeN([field], state => state.field(field)?.marks ?? []),
        EditorView.decorations.from(field, boxes => boxes?.rows ?? Decoration.none),
    ],
})

export const getBoxes = (state: EditorState) => state.field(boxesField, false) ?? null

const look = EditorView.baseTheme({
    // Room for a word and, below it, for the name of a part. Each box around it adds its own.
    '.cm-line': { lineHeight: 'calc(1.32em + 14px + 8px * var(--levels, 0))' },
    '.cm-gutterElement': { display: 'flex', alignItems: 'center', justifyContent: 'flex-end' },
    '.code-word': { padding: '1px 5px', borderRadius: '6px' },
    '.code-fill': { padding: 'calc(1px + 4px * var(--level)) 6px', borderRadius: '8px', backgroundColor: 'color-mix(in oklab, var(--color-slate-500) 8%, transparent)' },
    '.code-call': { backgroundColor: 'color-mix(in oklab, var(--color-teal-500) 12%, transparent)' },
    // a box of more than one line is drawn behind the text (EditorBoxes); here it only gets its room
    '.code-open.is-start': { paddingLeft: '6px' },
    '.code-open.is-end': { paddingRight: '6px' },
    ':is(.code-fill, .code-open).has-before': { marginLeft: '6px' },
    ':is(.code-fill, .code-open).has-after': { marginRight: '6px' },
})

// Every other mark, like the colors of the words, stands inside the boxes.
export const boxes: Extension = [Prec.lowest(boxesField), look]
