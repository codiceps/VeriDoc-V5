import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The API is always reached under /api on the same address, in development and in production.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' } },
});
