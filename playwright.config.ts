import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:5173'

export default defineConfig({
    testDir: 'e2e',
    outputDir: 'test-results',
    fullyParallel: true,
    reporter: 'list',
    use: { baseURL: url, actionTimeout: 10_000, trace: 'retain-on-failure' },
    projects: [
        {
            name: 'desktop',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1536, height: 760 },
            },
        },
        // WebKit is the engine every iPhone browser uses
        { name: 'phone', use: devices['iPhone 13'] },
    ],
    webServer: {
        command: 'npm run dev -- --port 5173 --strictPort',
        url,
        reuseExistingServer: true,
    },
})
