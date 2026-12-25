import fs from 'node:fs'
import path from 'node:path'

const EXAMPLES = path.resolve(__dirname, '../../../examples')

// The code of every example program, with its place in the examples folder as its name.
export const readExamples = () => fs.readdirSync(EXAMPLES).flatMap(folder =>
    fs.readdirSync(path.join(EXAMPLES, folder)).map(file => ({ name: `${folder}/${file}`, code: fs.readFileSync(path.join(EXAMPLES, folder, file), 'utf8') })))
