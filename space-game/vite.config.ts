/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Allow public HTTPS tunnels (localtunnel, ngrok, etc.) so mobile devices
    // can access the game on the same network.
    allowedHosts: true,
  },
  test: {
    // The simulation core is plain maths, so it needs no DOM or WebGL.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
