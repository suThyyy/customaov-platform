/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const DEFAULT_SITE_URL = 'https://customaov-platform.vercel.app'

function resolveSiteOrigin(mode: string): string {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const explicit = env.VITE_SITE_URL?.trim() || process.env.VITE_SITE_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (vercelHost) {
    const normalized = vercelHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    if (normalized) return `https://${normalized}`
  }
  return DEFAULT_SITE_URL
}

function ogImageOriginPlugin(): Plugin {
  let mode = 'production'
  return {
    name: 'customaov-og-image-origin',
    configResolved(config) {
      mode = config.mode
    },
    transformIndexHtml(html) {
      const origin = resolveSiteOrigin(mode)
      return html.replaceAll('content="/og/cover.jpg"', `content="${origin}/og/cover.jpg"`)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ogImageOriginPlugin()],
  server: {
    port: 5174,
    strictPort: true,
  },
  test: {
    // Bound jsdom workers: unrestricted parallel App imports can outlive a
    // test timeout and pollute the following test after its cleanup runs.
    maxWorkers: 4,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // Không để `.env.local` của dev (vd. VITE_DATA_SOURCE=supabase) đổi chế độ khi chạy test.
    // Test cần chế độ khác tự ép bằng vi.mock/vi.stubEnv.
    env: { VITE_DATA_SOURCE: 'mock', VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  },
})
