import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['monaco-editor'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://www.gitstudy.top',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
