import { build, defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// The simulator as a package for other sites, like the lessons site: `npm run build:lib`
// writes it to dist-lib, and `npm pack dist-lib` makes the file each GitHub release carries.
// Its three entries are src/sim/index.ts (everything), engine.ts (no drawing, runs in Node too)
// and light.ts (for pages that show no run). The site's own Tailwind draws its styles: it
// imports `theme.css`, which also points Tailwind at the package's files for their classes.

const root = import.meta.dirname
const out = path.resolve(root, 'dist-lib')
const app = JSON.parse(readFileSync(path.resolve(root, 'package.json'), 'utf8'))

// The site brings these once, for itself and the simulator.
const SHARED = ['react', 'react-dom', 'react-router']
// The code font: the site's build serves its files, and only pages with a run load them. In
// the package they would be text inside its CSS, which every page downloads.
const FONT = '@fontsource/jetbrains-mono'
const isShared = (id: string) => [...SHARED, FONT].some(name => id === name || id.startsWith(`${name}/`))

const alias = {
    '@': path.resolve(root, './src'),
    // the voice: the package's build for browsers. Its main build reads files with Node.
    'kokoro-js': path.resolve(root, './node_modules/kokoro-js/dist/kokoro.web.js'),
}

// The voice runs in a worker. The package carries it as a file of its own, voice.worker.js,
// and names it so that the site's build finds it (`new Worker(new URL('./…', import.meta.url))`)
// and serves it. Built into the package's code, its address would point into the site's folder.
const WORKER = 'kokoro.worker'
// not the name of the source: the build would find kokoro.worker.ts behind kokoro.worker.js
const WORKER_FILE = 'voice.worker.js'
const WORKER_PLACE = '__VOICE_WORKER_URL__'
const keepWorker = (): Plugin => ({
    name: 'keep-worker',
    enforce: 'pre',
    // A stand-in first: this build would make a worker of its own from that pattern.
    transform(code, id) {
        if (!id.endsWith('/src/voice/voice.ts')) return null
        const from = `new URL('./${WORKER}.ts', import.meta.url)`
        if (!code.includes(from)) throw new Error(`voice.ts no longer makes its worker with ${from}: change keepWorker`)
        return { code: code.replace(from, WORKER_PLACE), map: null }
    },
    renderChunk(code) {
        if (!code.includes(WORKER_PLACE)) return null
        return { code: code.replace(WORKER_PLACE, `new URL('./${WORKER_FILE}', import.meta.url)`), map: null }
    },
})
const buildWorker = () => build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    resolve: { alias },
    define: { __dirname: '""' },
    build: {
        outDir: out,
        emptyOutDir: false,
        sourcemap: true,
        minify: false,
        lib: { entry: path.resolve(root, `src/voice/${WORKER}.ts`), formats: ['es'], fileName: () => WORKER_FILE },
        rolldownOptions: { output: { chunkFileNames: 'voice/[name]-[hash].js' } },
    },
})

// The types of the code's parts, which the engine's types name, and the code font.
const NEEDED = ['@types/estree', FONT]

const writePackage = (): Plugin => ({
    name: 'write-package',
    apply: 'build',
    async closeBundle() {
        await buildWorker()

        // the app's styles without Tailwind itself, which the site imports first. The two
        // sheets of other packages it imports are written into it, so the site needs neither.
        const readSheet = (name: string) => readFileSync(path.resolve(root, 'node_modules', name), 'utf8')
        const css = readFileSync(path.resolve(root, 'src/index.css'), 'utf8')
            .replace(/^@import 'tailwindcss';\n/m, '')
            .replace(/^@import 'tw-animate-css';\n/m, () => `${readSheet('tw-animate-css/dist/tw-animate.css')}\n`)
            .replace(/^@import 'shadcn\/tailwind.css';\n/m, () => `${readSheet('shadcn/dist/tailwind.css')}\n`)
        if (/^@import/m.test(css)) throw new Error('src/index.css imports a sheet the package does not carry: write it into theme.css here')
        writeFileSync(path.join(out, 'theme.css'), `/* The simulator's theme. Import it after Tailwind: @import 'tailwindcss'; */\n@source './';\n\n${css}`)

        const pick = (names: string[], from: Record<string, string>) =>
            Object.fromEntries(names.map(name => [name, from[name]]))
        const manifest = {
            name: '@websims/js-sim',
            version: app.version,
            description: app.description,
            type: 'module',
            license: app.license,
            repository: { type: 'git', url: 'https://github.com/WebSims/javascript' },
            sideEffects: ['*.css'],
            exports: {
                '.': { types: './types/sim/index.d.ts', default: './index.js' },
                './engine': { types: './types/sim/engine.d.ts', default: './engine.js' },
                './light': { types: './types/sim/light.d.ts', default: './light.js' },
                './theme.css': './theme.css',
            },
            peerDependencies: pick(SHARED, app.dependencies),
            dependencies: {
                ...pick(NEEDED.filter(name => app.dependencies[name]), app.dependencies),
                ...pick(NEEDED.filter(name => app.devDependencies[name]), app.devDependencies),
            },
        }
        writeFileSync(path.join(out, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    },
})

export default defineConfig({
    plugins: [keepWorker(), react(), nodePolyfills(), writePackage()],
    define: {
        __dirname: '""',
    },
    worker: {
        format: 'es',
    },
    resolve: { alias },
    publicDir: false,
    build: {
        outDir: out,
        emptyOutDir: true,
        sourcemap: true,
        // the site's build makes it small, and a learner's mistakes stay readable here
        minify: false,
        lib: {
            entry: {
                index: path.resolve(root, 'src/sim/index.ts'),
                engine: path.resolve(root, 'src/sim/engine.ts'),
                light: path.resolve(root, 'src/sim/light.ts'),
            },
            formats: ['es'],
        },
        rolldownOptions: {
            external: isShared,
        },
    },
})
