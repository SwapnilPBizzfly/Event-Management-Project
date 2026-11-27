import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], server: { host: '127.0.0.1', port: 5174, strictPort: true }, test: { environment: 'node', globals: true, testTimeout: 15000, hookTimeout: 30000 } });
