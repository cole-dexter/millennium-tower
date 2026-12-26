import { defineConfig } from 'cf/config'

// Assets only. No worker script, service binding, account or token.
export default defineConfig({
  worker: {
    name: 'millennium-tower-tracker',
    compatibilityDate: '2026-12-01',
    domains: ['millennium.co-dex.io'],
    workersDev: false,
    previewUrls: false,
  },
})
