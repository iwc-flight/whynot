import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from /iwc_flight/; the Pages workflow sets BASE_PATH.
  base: process.env.BASE_PATH || '/',
  // 5180, not Vite's default 5173: another local project already serves on 5173.
  // host: true also listens on the Wi-Fi network, so a phone on the same
  // network can open the dev site (the address is printed as "Network").
  server: { port: 5180, strictPort: true, host: true, open: 'http://127.0.0.1:5180/' },
  preview: { port: 5181, strictPort: true, host: '127.0.0.1' },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: { manualChunks: { three: ['three'], r3f: ['@react-three/fiber', '@react-three/drei'] } },
    },
  },
});
