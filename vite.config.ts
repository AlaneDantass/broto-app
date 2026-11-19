import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/node_modules/')) {
            if (
              norm.includes('/node_modules/react/') ||
              norm.includes('/node_modules/react-dom/') ||
              norm.includes('/node_modules/react-router/') ||
              norm.includes('/node_modules/react-router-dom/')
            ) {
              return 'vendor-react';
            }
            if (norm.includes('/node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (norm.includes('/node_modules/@dnd-kit/')) {
              return 'vendor-dnd';
            }
            if (norm.includes('/node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
          }
          return undefined;
        },
      },
    },
  },
})
