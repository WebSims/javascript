import { readFileSync } from 'node:fs'
import path from 'node:path'

// The audit's programs: one per line of snippets.txt, under `## category` headings.
export type Snippet = { category: string, code: string }

export const readSnippets = (): Snippet[] => {
    const snippets: Snippet[] = []
    let category = 'other'
    for (const line of readFileSync(path.join(import.meta.dirname, 'snippets.txt'), 'utf8').split('\n')) {
        if (line.startsWith('## ')) category = line.slice(3).trim()
        else if (line.trim()) snippets.push({ category, code: line })
    }
    return snippets
}
