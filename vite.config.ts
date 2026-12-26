import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Exercise the same security policy in Playwright and the static host.
const headers = Object.fromEntries(
  readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
    .split('\n/assets/')[0]
    .split('\n')
    .slice(1)
    .filter((line) => line.includes(':'))
    .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]),
)

export default defineConfig(async ({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'cloudflare' ? (await import('@cloudflare/vite-plugin')).cloudflare() : []),
  ],
  preview: { headers },
  build: { target: 'es2022', chunkSizeWarningLimit: 650, sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}))
