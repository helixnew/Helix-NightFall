
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.NIGHTFALL_API_PORT || '3001';
const apiTarget = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true
      },
      '/socket.io': {
        target: apiTarget,
        ws: true,
        changeOrigin: true
      }
    }
  }
});
