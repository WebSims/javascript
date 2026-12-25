import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The HTML asks at once for the files of the page its address names (PAGES in vite.config.ts).
// A route that is added to App.tsx without a row there asks for the files of another page, or
// for none. Both files are read as text: neither can be imported in a test.
const app = readFileSync('src/App.tsx', 'utf8')
const config = readFileSync('vite.config.ts', 'utf8')

// PartsPage -> '/parts/PartsPage.tsx'
const files = new Map([...app.matchAll(/const (\w+) = lazy\(\(\) => import\('\.\/containers(\/[\w/-]+)'\)\)/g)]
    .map(([, name, file]) => [name, `${file}.tsx`]))

// '/parts' -> PartsPage. SimulatorWrapper holds SimulatorPage.
const routes = [...app.matchAll(/path: "([^"*]+)",\s*element: .*?<(\w+) \/>/g)]
    .map(([, path, page]) => ({ path, page: page === 'SimulatorWrapper' ? 'SimulatorPage' : page }))

const table = /const PAGES[^=]*= \[\n([\s\S]*?)\n\]/.exec(config)?.[1] ?? ''
const rows = [...table.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(([, address, file]) => ({ address, file }))

describe('the files the HTML asks for at once', () => {
    it('reads the pages, the routes and the rows', () => {
        expect([...files.keys()].sort()).toEqual(['PartsPage', 'SimulatorPage'])
        expect(routes.length).toBeGreaterThan(files.size - 1)
        expect(rows.length).toBe(files.size)
    })

    it.each(routes)('$path asks for the files of $page', ({ path, page }) => {
        const address = path.replace(/:\w+/g, 'one')
        expect(rows.find(row => new RegExp(row.address).test(address))?.file).toBe(files.get(page))
    })

    it('asks for nothing at an address no page has', () => {
        expect(rows.find(row => new RegExp(row.address).test('/nothing/here'))).toBeUndefined()
    })
})
