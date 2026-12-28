import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  build: {
    // MapLibre GL JS is ~2.1 MB minified (~600 kB gzipped) as a single WebGL engine chunk
    chunkSizeWarningLimit: 2500,
  },
})
