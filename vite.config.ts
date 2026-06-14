import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // '@/...' resolves to 'src/...' — standard convention for avoiding
      // brittle relative imports like '../../hooks/useLlmWorker'
      '@': resolve(__dirname, 'src'),
    },
  },
})
