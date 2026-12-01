import { defineConfig } from '@playwright/test'
export default defineConfig({
 testDir:'./tests/browser',
 workers:1,
 use:{baseURL:'http://127.0.0.1:4179',headless:true,reducedMotion:'reduce',screenshot:'only-on-failure'},
 webServer:{command:'node node_modules/vite/bin/vite.js preview --configLoader native --host 127.0.0.1 --port 4179 --strictPort',url:'http://127.0.0.1:4179',reuseExistingServer:!process.env.CI,timeout:20000}
})

