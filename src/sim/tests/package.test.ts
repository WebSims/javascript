import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The release workflow runs `npm run build:lib` to attach the package to each release. A merge
// that takes another branch's package.json can drop the script without a word.
describe('the simulator package', () => {
    it('has the script the release workflow builds it with', () => {
        const app = JSON.parse(readFileSync('package.json', 'utf8'))
        const workflow = readFileSync('.github/workflows/release.yml', 'utf8')
        expect(workflow).toContain('npm run build:lib')
        expect(app.scripts['build:lib']).toContain('vite.lib.config.ts')
    })
})
