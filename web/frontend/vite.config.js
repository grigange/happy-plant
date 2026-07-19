import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite serves the app on :5173 and proxies the JSON API to the Flask
// process on :8080 (run Flask separately or via docker-compose).
// Build: emits a hashed static bundle into ./dist, which Flask serves in prod.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
