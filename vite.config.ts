import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from "path"
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// The voice is several times faster with threads, and a browser only gives a page threads
// when the page is isolated from other sites. On the live site, public/_headers does the same.
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

// Every page is a download of its own, so the page of lessons stays small and the playground
// does not wait for the lessons (see App.tsx). The HTML asks for the files of the page its
// address names at once, without waiting for the first script to run and ask for them.
// The first match wins. An address that matches none is the page for lost addresses (App.tsx).
const PAGES: [address: string, file: string][] = [
  ['^/learn/?$', '/learn/LearnPage.tsx'],
  ['^/learn/practice/?$', '/learn/PracticePage.tsx'],
  ['^/learn/puzzle/', '/learn/PuzzlePage.tsx'],
  ['^/learn/bug/', '/learn/BugPage.tsx'],
  ['^/learn/project/', '/learn/ProjectPage.tsx'],
  ['^/learn/read/', '/learn/ReadPage.tsx'],
  ['^/learn/words/?$', '/learn/WordsPage.tsx'],
  ['^/learn/next/?$', '/learn/NextPage.tsx'],
  ['^/learn/', '/learn/LessonPage.tsx'],
  ['^/parts/?$', '/parts/PartsPage.tsx'],
  ['^/(examples/[^/]+/?)?$', '/simulator/SimulatorPage.tsx'],
]

const preloadPages = (): Plugin => ({
  name: 'preload-pages',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      if (!bundle) return html
      // every file once, and each page as the places of its files in that list
      const names: string[] = []
      const pages: [string, number[]][] = []
      for (const [address, source] of PAGES) {
        const page = Object.values(bundle).find(file => file.type === 'chunk' && file.facadeModuleId?.endsWith(source))
        if (!page) continue
        const files = new Set<string>()
        const add = (name: string) => {
          const file = bundle[name]
          if (files.has(name) || file?.type !== 'chunk') return
          files.add(name)
          file.imports.forEach(add)
        }
        add(page.fileName)
        pages.push([address, [...files].map(name => {
          if (!names.includes(name)) names.push(name)
          return names.indexOf(name)
        })])
      }
      if (pages.length === 0) return html
      const script = `<script>(function(f,p){for(const[a,l]of p)if(new RegExp(a).test(location.pathname)){for(const i of l){const e=document.createElement('link');e.rel='modulepreload';e.crossOrigin='';e.href='/'+f[i];document.head.appendChild(e)}break}})(${JSON.stringify(names)},${JSON.stringify(pages)})</script>`
      return html.replace('</head>', `  ${script}\n  </head>`)
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  server: { headers: isolation },
  preview: { headers: isolation },
  plugins: [react(), tailwindcss(), nodePolyfills(), preloadPages()],
  build: {
    rolldownOptions: {
      output: {
        // The parser is half of the app's code and React a tenth, and neither changes from
        // release to release. As files of their own, a returning learner's browser keeps them.
        codeSplitting: {
          groups: [
            // what the browser lacks from Node; the parser and React both lean on it
            { name: 'shims', test: /node_modules[\\/](vite-plugin-node-polyfills|buffer|process|base64-js|ieee754)[\\/]/, priority: 40 },
            { name: 'parser', test: /node_modules[\\/]hermes-(parser|estree)[\\/]/, priority: 30 },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/, priority: 20 },
            // the code editor: loaded after the page, and the same from release to release
            { name: 'codemirror', test: /node_modules[\\/](@codemirror|@lezer|@marijn|style-mod|w3c-keyname|crelt)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  define: {
    __dirname: '""',
  },
  // CF_PAGES_BRANCH and CF_PAGES_COMMIT_SHA come from Cloudflare Pages builds
  envPrefix: ['VITE_', 'CF_PAGES_'],
  // The voice's worker loads its model code in pieces
  worker: {
    format: 'es',
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      // The voice: the package's build for browsers. Its main build reads files with Node.
      "kokoro-js": path.resolve(import.meta.dirname, "./node_modules/kokoro-js/dist/kokoro.web.js"),
    },
  },
})
