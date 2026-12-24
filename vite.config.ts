/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
  ],
  build: {
    manifest: true, // read by scripts/first-paint.mjs, then removed
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // Needed by every page. Everything else travels with the page that uses it.
            if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|react-helmet-async|cookie|set-cookie-parser)\//.test(id)) return 'react-vendor';
            if (id.includes('@supabase')) return 'supabase';
          }
        }
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
})
