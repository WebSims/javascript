import { clamp } from '@/components/stage/geometry'

// The printer in the corner of the canvas: how much of its paper shows, and how much room the
// camera keeps free for it. No rendering here (see Printed.tsx).

export const PRINTER = {
    // one line of text on the paper, in pixels, and the room above and under the text
    row: 20,
    padTop: 12,
    padBottom: 6,
    // the machine under the paper
    body: 16,
    // The paper shows its last lines only: at least this many, and everything the program
    // printed last, like a whole table, up to this many.
    rows: { least: 3, most: 9 },
    // between the paper and what the camera shows
    gap: 16,
}

// The paper keeps this many of the newest texts.
const KEPT_TEXTS = 30

export type PaperRow = {
    key: string
    text: string
    // a line of what the program printed last
    isNewest: boolean
}

// How many lines a printed text takes: a table is one text of many lines.
const countRows = (texts: string[]) => texts.reduce((sum, text) => sum + text.split('\n').length, 0)

// The paper line by line, oldest first, and how many texts before it are not on it any more.
export const getPaperRows = (output: string[]): { rows: PaperRow[], earlier: number } => {
    const earlier = Math.max(0, output.length - KEPT_TEXTS)
    const rows = output.slice(earlier).flatMap((text, position) =>
        text.split('\n').map((line, row) => ({ key: `${earlier + position}:${row}`, text: line, isNewest: earlier + position === output.length - 1 })))
    return { rows, earlier }
}

// How many lines of the paper stand out of the printer. On a narrow screen there is room for one.
export const countShownRows = (output: string[], isNarrow: boolean) => {
    if (isNarrow) return 1
    const most = clamp(countRows(output.slice(-1)), PRINTER.rows.least, PRINTER.rows.most)
    return Math.min(countRows(output.slice(-PRINTER.rows.most)), most)
}

export const getPaperHeight = (rows: number) => PRINTER.padTop + rows * PRINTER.row + PRINTER.padBottom

// How many lines a step prints: the paper moves up by them.
export const countFedRows = (output: string[], before: string[]) => countRows(output.slice(before.length))

// The room at the bottom of a wide canvas that the camera keeps free, so that the paper never
// lies over the code. `bare` is the room it keeps when nothing is printed.
export const getPrinterRoom = (output: string[], bare: number) =>
    output.length === 0 ? bare : PRINTER.body + getPaperHeight(countShownRows(output, false)) + PRINTER.gap
