import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** FastAPI app (see README); same-origin proxy in dev avoids CORS when the UI uses relative API URLs. */
const apiTarget = process.env.VITE_DEV_PROXY_TARGET ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/profiles': { target: apiTarget, changeOrigin: true },
      '/validate': { target: apiTarget, changeOrigin: true },
      '/evaluate': { target: apiTarget, changeOrigin: true },
      '/health': { target: apiTarget, changeOrigin: true },
      '/ready': { target: apiTarget, changeOrigin: true },
      '/models': { target: apiTarget, changeOrigin: true },
    },
  },
})
