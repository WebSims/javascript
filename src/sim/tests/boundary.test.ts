import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The lessons are moving to a site of their own, which installs the simulator as a package.
// So they take the simulator only through its public entries (src/sim). Besides those, they
// may use their own folders and small parts the new site keeps a copy of.
const LEARNING = ['lessons', 'components/learn', 'containers/learn']
const OWN = [
    '@/sim', '@/sim/engine', '@/sim/light',
    '@/lib/utils', '@/components/ui/button', '@/components/ui/spinner', '@/components/ui/kbd',
    '@/hooks/usePageTitle', '@/hooks/useScrollPlace',
    // the site's frame: the new site has its own
    '@/layouts/MainLayout',
]

const listFiles = (folder: string): string[] => readdirSync(`src/${folder}`, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? listFiles(`${folder}/${entry.name}`) : /\.tsx?$/.test(entry.name) ? [`${folder}/${entry.name}`] : [])

const isAllowed = (name: string) =>
    !name.startsWith('@/') && !name.startsWith('.')
    || OWN.includes(name)
    || LEARNING.some(folder => name.startsWith(`@/${folder}/`))

describe('the lessons use the simulator through src/sim only', () => {
    const files = LEARNING.flatMap(listFiles)

    it('finds the files of the lessons', () => {
        expect(files.length).toBeGreaterThan(50)
    })

    // When this fails: export what the lessons need from src/sim (light.ts when a page that
    // shows no run needs it, engine.ts when it draws nothing), and import it from there.
    it.each(files)('%s', file => {
        const text = readFileSync(path.join('src', file), 'utf8')
        const names = [...text.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm), ...text.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)]
            .map(match => match[1])
        expect(names.filter(name => !isAllowed(name))).toEqual([])
    })
})
