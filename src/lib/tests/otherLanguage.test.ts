import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { readCodeError } from '@/lib/codeError'
import { findOtherLanguage } from '@/lib/otherLanguage'

const PAGE = `<!DOCTYPE html>
<html>
  <body>
    <h1>Hello</h1>
    <script>
      console.log('hi')
    </script>
  </body>
</html>
`

const PYTHON = `def greet(name):
    print("Hello " + name)

greet("Sam")
`

const samples: [name: string, code: string, says: RegExp, line: number][] = [
    ['a whole page', PAGE, /file of a web page \(HTML\).*between <script> and <\/script>/, 1],
    ['a page that starts with its script', "<script>\n  let a = 1\n</script>\n", /web page \(HTML\)/, 1],
    ['tags alone', '<h1>Hello</h1>\n<p>World</p>\n', /looks like HTML, the language that builds a web page/, 1],
    ['a script tag below JavaScript', "let a = 1\n</script>\n<p>Done</p>\n", /web page \(HTML\)/, 2],
    ['a Python function', PYTHON, /looks like Python/, 1],
    ['Python blocks', 'count = 0\nwhile count < 3:\n    count += 1\nif count == 3:\n    print(count)\n', /looks like Python/, 2],
    ['Python with elif', 'if age > 18:\n    print("adult")\nelif age > 12:\n    print("teen")\n', /looks like Python/, 1],
    ['a Python 2 print', 'print "Hello"\n', /looks like Python/, 1],
    ['Java', 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hi");\n  }\n}\n', /looks like Java\. In spite of the name/, 1],
    ['C', '#include <stdio.h>\nint main() {\n  printf("Hi");\n  return 0;\n}\n', /looks like C or C\+\+/, 1],
    ['a style sheet', 'h1 {\n  color: red;\n  font-size: 20px;\n}\n', /looks like CSS/, 1],
    ['a style sheet with a class', '.card, #top {\n  padding: 4px;\n}\n', /looks like CSS/, 1],
]

const plain: [code: string, shown: string][] = [
    ['Hello world\n', 'console.log("Hello world")'],
    ['hello, world!\n', 'console.log("hello, world!")'],
    ['My name is Sam\nI am 12\n', 'console.log("My name is Sam")'],
    ['this is a very long sentence that a newcomer typed to see what the computer does with it\n', 'console.log("Hello")'],
]

// JavaScript with a mistake in it: the slips of the hand keep their own words.
const ours = [
    'let a = \n',
    'if (age > 18):\n  console.log("adult")\n',
    'let x = 5 if y else 3\n',
    'function App() {\n  return (\n    <div>Hello</div>\n  )\n\nlet a = 1\n',
    'const user = {\n  name: "Sam"\n  age: 12\n}\n',
    'for (let i = 0; i < 3; i++)\n  console.log(i\n',
    'switch (day) {\n  case 1:\n    console.log("one")\n  default:\n    console.log("other"\n}\n',
    'else {\n  color: red\n}\n',
    'class Dog xtends Animal {}\n',
    'let total = 1 <\n',
    // a slip with words of its own (codeSlips.ts)
    'let apples pears\n',
    'function greet name\n',
    'print hello world\n',
    'if age is 18\n',
    'Hello world\nlet a = \n',
    'int x = 5\n',
    'def greet(name) {\n  return name\n}\n',
]

const listFiles = (folder: string): string[] => readdirSync(folder).flatMap(name => {
    const path = join(folder, name)
    return statSync(path).isDirectory() ? listFiles(path) : /\.js$/.test(name) ? [path] : []
})

describe('code in another language', () => {
    it.each(samples)('tells %s', (_, code, says, line) => {
        const found = findOtherLanguage(code)
        expect(found?.message).toMatch(says)
        expect(found?.message).toContain('The playground runs JavaScript only.')
        expect(found?.place.line).toBe(line)
    })

    it.each(plain)('tells plain words in %j', (code, shown) => {
        const found = findOtherLanguage(code)
        expect(found?.message).toContain('This reads as plain words, not as code.')
        expect(found?.message).toContain(shown)
        expect(found?.place).toEqual({ line: 1, column: 1 })
    })

    it.each(ours)('leaves JavaScript with a mistake alone: %j', code => {
        expect(findOtherLanguage(code)).toBe(null)
    })

    it('calls none of the examples another language', () => {
        const files = listFiles('src/examples')
        expect(files.length).toBeGreaterThan(30)
        for (const file of files) expect(findOtherLanguage(readFileSync(file, 'utf8')), file).toBe(null)
    })

    it('is what the mistake says, in place of the sign the parser stopped at', () => {
        for (const code of [PAGE, PYTHON]) {
            let words = ''
            try {
                parseCode(code)
            } catch (error) {
                words = error instanceof Error ? error.message : String(error)
            }
            expect(words).not.toBe('')
            const read = readCodeError(words, code)
            expect(read.message).toMatch(/^This looks like/)
            expect(read.line).toBe(1)
        }
    })
})
