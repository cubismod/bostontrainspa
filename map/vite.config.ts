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
    rollupOptions: {
      external: [/^.*\.test\.ts$/],
      input: resolve(
        fileURLToPath(new URL('.', import.meta.url)),
        'src/main.ts'
      ),
      output: {
        entryFileNames: 'app.js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.[0] === 'main.css') return 'app.css'
          return '[name].[ext]'
        },
        manualChunks: {
          maptiler: ['@maptiler/leaflet-maptilersdk'],
          turf: [
            '@turf/along',
            '@turf/distance',
            '@turf/helpers',
            '@turf/length',
            '@turf/nearest-point-on-line'
          ]
        }
      }
    },
    target: 'es2020',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_getters: true,
        passes: 2
      },
      mangle: true,
      format: { comments: false }
    },
    sourcemap: false,
    chunkSizeWarningLimit: 600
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
