import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { federation } from '@module-federation/vite';

// https://vite.dev/config/
export default defineConfig({
  // A federated remote's emitted assets must resolve from the remote origin,
  // not from whichever host page loaded remoteEntry.js.
  base: 'https://drones.laoye-frontend.ca/',
  server: {
    origin: 'https://drones.laoye-frontend.ca',
  },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [
    react(),
    federation({
      name: 'drones_app',
      filename: 'remoteEntry.js',
      exposes: {
        './DronesApp': './src/components/drones',
        './DroneApp': './src/components/drone'
      },
      shared: {
        react: {
          singleton: true,
          requiredVersion: '^19.3.1',
        },
        'react-dom': {
          singleton: true,
          requiredVersion: '^19.3.1',
        },
      },
    })
  ],
  build: {
    // MapLibre GL JS is ~2.1 MB minified (~600 kB gzipped) as a single WebGL engine chunk
    chunkSizeWarningLimit: 2500,
  },
})
