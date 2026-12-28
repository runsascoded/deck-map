import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: '../public',
  server: {
    port: 4618,
    host: true,
    allowedHosts: true,
  },
})
