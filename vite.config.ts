import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        // Agent 长任务可能数分钟；避免代理提前切断导致 Infini 有结果但前端收不到
        timeout: 300_000,
        proxyTimeout: 300_000,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
})
