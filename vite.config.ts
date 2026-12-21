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

// The playground is a download of its own, so the page of lessons stays small (see App.tsx).
// On the playground's own addresses the page asks for its files at once, in the HTML, without
// waiting for the first script to run and ask for them.
const preloadPlayground = (): Plugin => ({
  name: 'preload-playground',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const page = Object.values(bundle ?? {}).find(file => file.type === 'chunk' && file.facadeModuleId?.endsWith('/SimulatorPage.tsx'))
      if (!bundle || !page) return html
      const files = new Set<string>()
      const add = (name: string) => {
        const file = bundle[name]
        if (files.has(name) || file?.type !== 'chunk') return
        files.add(name)
        file.imports.forEach(add)
      }
      add(page.fileName)
      const script = `<script>if(!/^\\/(learn|parts)(\\/|$)/.test(location.pathname))for(const f of ${JSON.stringify([...files])}){const l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href='/'+f;document.head.appendChild(l)}</script>`
      return html.replace('</head>', `  ${script}\n  </head>`)
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  server: { headers: isolation },
  preview: { headers: isolation },
  plugins: [react(), tailwindcss(), nodePolyfills(), preloadPlayground()],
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
