// The package's types (tsconfig.lib.json) name files the way the app does, `@/core/types`.
// A site that installs the package has no `@`, so each such name becomes a relative one.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const types = path.resolve(import.meta.dirname, '../dist-lib/types')

const files = (await readdir(types, { recursive: true })).filter(file => file.endsWith('.d.ts'))
for (const file of files) {
    const text = await readFile(path.join(types, file), 'utf8')
    const from = path.dirname(file)
    const fixed = text.replace(/(['"])@\/([^'"]+)\1/g, (_, quote, name) => {
        const relative = path.relative(from, name).split(path.sep).join('/')
        return `${quote}${relative.startsWith('.') ? relative : `./${relative}`}${quote}`
    })
    if (fixed !== text) await writeFile(path.join(types, file), fixed)
}
console.log(`Types: ${files.length} files in dist-lib/types`)
