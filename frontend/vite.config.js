import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Fixed port: it must match CLIENT_URL in backend/.env, or the browser blocks API calls (CORS)
  server: { port: 5174, strictPort: true },
})
