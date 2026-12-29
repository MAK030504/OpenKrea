import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  // Keep both embedded editors' keyboard shortcuts and global styles isolated.
  build: {
    rolldownOptions: {
      input: {
        studio: resolve('index.html'),
        layers: resolve('minipaint/index.html'),
        scan: resolve('scan.html'),
      },
    },
  },
  worker: { format: 'es' },
  css: {
    preprocessorOptions: {
      scss: { loadPaths: [resolve('node_modules/@playcanvas/pcui/dist')] },
    },
  },
})
