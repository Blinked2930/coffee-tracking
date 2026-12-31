import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

process.env.TZ = 'Europe/Tirane'
const stub = path.resolve(__dirname, 'tests/stubs.ts')

// Kept apart from vite.config.ts so tests don't load the PWA plugin.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // The notification functions run on Deno and load these from the web.
      'https://deno.land/std@0.168.0/http/server.ts': stub,
      'https://esm.sh/@supabase/supabase-js@2': stub,
      'npm:web-push': stub,
    },
  },
  test: { include: ['tests/**/*.test.{ts,tsx}'], restoreMocks: true },
})
