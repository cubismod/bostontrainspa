import { defineConfig } from 'vite'
import { resolve } from 'path'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [tailwindcss()],
  root: 'src',
  envDir: '../..',
  build: {
    outDir: '../../static',
    emptyOutDir: false,
    rollupOptions: {
      external: [/^.*\.test\.ts$/],
      input: {
        main: resolve(
          fileURLToPath(new URL('.', import.meta.url)),
          'src/main.ts'
        ),
        vehicles: resolve(
          fileURLToPath(new URL('.', import.meta.url)),
          'src/vehicles.ts'
        )
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.[0]?.endsWith('.css')) return 'app-[name].[ext]'
          return '[name]-[hash].[ext]'
        },
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return
          if (id.includes('@maptiler/leaflet-maptilersdk'))
            return 'maptiler-leaflet'
          if (id.includes('@maptiler/sdk')) return 'maptiler-sdk'
          if (id.includes('maplibre-gl')) return 'maplibre'
          if (id.includes('@turf/')) return 'turf'
        }
      }
    },
    target: 'es2020',
    minify: 'esbuild',
    sourcemap: false,
    chunkSizeWarningLimit: 600
  },
  esbuild: {
    drop: ['console', 'debugger'],
    legalComments: 'none'
  },
  define: {
    global: 'globalThis'
  },
  envPrefix: ['VITE_', 'MT_', 'VEHICLES_', 'BOS_'],
  resolve: {
    alias: {
      leaflet$: 'leaflet/dist/leaflet.js'
    }
  },
  server: {
    port: 3000,
    open: true
  }
})
