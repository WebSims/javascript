import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from "path"
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), nodePolyfills()],
  define: {
    __dirname: '""',
  },
  // CF_PAGES_BRANCH and CF_PAGES_COMMIT_SHA come from Cloudflare Pages builds
  envPrefix: ['VITE_', 'CF_PAGES_'],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})
