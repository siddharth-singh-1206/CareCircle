import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Where the dev server forwards /api. Defaults to the API's default port.
// If port 5000 is taken by something else, run the API on another port and
// start the client with API_TARGET, e.g. (PowerShell):
//   $env:API_TARGET = 'http://127.0.0.1:5001'; npm run dev
const apiTarget = process.env.API_TARGET || 'http://127.0.0.1:5000';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true
      }
    }
  }
});
