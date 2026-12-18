import { defineConfig } from 'vite'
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

// https://vite.dev/config/
export default defineConfig({
  server: { headers: isolation },
  preview: { headers: isolation },
  plugins: [react(), tailwindcss(), nodePolyfills()],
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
