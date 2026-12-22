import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The list of lessons and the pages around it show no run, so they must not download the
// engine and its parser: with those, the list took more than twice as long to open on a phone.
// One import is enough to bring them back, so this follows every import from these pages.
// `import type` is left out: it is gone from the built files.
const LIGHT_PAGES = ['containers/learn/LearnPage.tsx', 'containers/learn/WordsPage.tsx', 'containers/learn/NextPage.tsx']

// core/types.ts is small and holds no engine code.
const isEngine = (file: string) => file.startsWith('core/') && file !== 'core/types.ts'

const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']

const findFile = (from: string, name: string): string | null => {
    const base = name.startsWith('@/') ? name.slice(2) : name.startsWith('.') ? path.join(path.dirname(from), name) : null
    if (base === null) return null
    const ending = ENDINGS.find(end => existsSync(`src/${base}${end}`) && statSync(`src/${base}${end}`).isFile())
    return ending === undefined ? null : path.normalize(`${base}${ending}`)
}

const readImports = (file: string): string[] => {
    const text = readFileSync(`src/${file}`, 'utf8')
    const named = [...text.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm)]
    const bare = [...text.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)]
    return [...named, ...bare].map(match => findFile(file, match[1])).filter(found => found !== null)
}

// The shortest chain of imports from a page to a file of the engine, or null.
const findEngineChain = (page: string): string[] | null => {
    const cameFrom = new Map<string, string | null>([[page, null]])
    const waiting = [page]
    while (waiting.length > 0) {
        const file = waiting.shift()!
        if (isEngine(file)) {
            const chain: string[] = []
            for (let at: string | null = file; at !== null; at = cameFrom.get(at) ?? null) chain.unshift(at)
            return chain
        }
        for (const next of readImports(file)) {
            if (cameFrom.has(next)) continue
            cameFrom.set(next, file)
            waiting.push(next)
        }
    }
    return null
}

describe('pages that show no run', () => {
    it('finds a chain of imports to the engine from a page that needs it', () => {
        expect(findEngineChain('containers/learn/LessonPage.tsx')).not.toBeNull()
    })

    // When this fails: write `import type` for a type, or move the code that needs the engine
    // to a file these pages do not import (as lessons/projectJobs.ts and lessons/shuffle.ts).
    it.each(LIGHT_PAGES)('%s does not import the engine', page => {
        expect(findEngineChain(page)?.join(' > ') ?? 'no chain').toBe('no chain')
    })
})
