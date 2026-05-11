import { defineConfig } from 'vite'
import { resolve } from 'path'
import { execSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

const release = (() => {
  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore']
    })
      .toString()
      .trim()
  } catch {
    return 'unknown'
  }
})()

export default defineConfig({
  plugins: [tailwindcss()],
  root: 'src',
  envDir: '../..',
  build: {
    outDir: '../../static',
    emptyOutDir: false,
    cssCodeSplit: false,
    rollupOptions: {
      external: [/^.*\.test\.ts$/],
      input: {
        app: resolve(
          fileURLToPath(new URL('.', import.meta.url)),
          'src/main.ts'
        ),
        schematic: resolve(
          fileURLToPath(new URL('.', import.meta.url)),
          'src/schematic-main.ts'
        )
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.some((name) => name.endsWith('.css'))) {
            return 'app.css'
          }
          return '[name].[ext]'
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
    global: 'globalThis',
    __APP_RELEASE__: JSON.stringify(release)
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
