import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4174'
export default defineConfig({
  testDir: './tests',
  use: { baseURL, locale: 'de-DE', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'Desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    ...[
      { name: 'iPhone', width: 390, height: 844 },
      { name: 'iPad', width: 820, height: 1180 },
    ].map(({ name, width, height }) => ({
      name,
      use: { browserName: 'webkit' as const, viewport: { width, height }, hasTouch: true, isMobile: true },
    })),
  ],
})
