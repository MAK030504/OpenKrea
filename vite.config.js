import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        studio: resolve('index.html'),
        layers: resolve('minipaint/index.html'),
      },
    },
  },
  worker: { format: 'es' },
})
