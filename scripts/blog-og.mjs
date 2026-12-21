// content1b: draws each post's link preview (src/pages/app/blog/OgCard.jsx) and saves it to
// public/blog/og/<slug>.png, 1200 by 630. Run on a machine with Chrome when a post's title or
// figures change, then commit the pictures:  node scripts/blog-og.mjs [CHROME_PATH]
// Windows: node scripts/blog-og.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe"

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'
import { loadPosts } from './content-html.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'public', 'blog', 'og')
const chrome = process.argv[2] || process.env.CHROME_PATH || '/usr/bin/google-chrome'

const server = await createServer({ configFile: path.join(root, 'tests', 'harness', 'vite.config.mjs'), logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
try {
    fs.mkdirSync(out, { recursive: true })
    for (const post of loadPosts()) {
        const page = await browser.newPage()
        await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 })
        await page.goto(`${url}/?path=${encodeURIComponent(`/og/${post.slug}`)}`, { waitUntil: 'networkidle0' })
        await page.evaluate(() => document.fonts.ready)
        const card = await page.waitForSelector('.lc-og', { timeout: 10000 })
        await card.screenshot({ path: path.join(out, `${post.slug}.png`) })
        await page.close()
        console.log(`  ${post.slug}.png`)
    }
} finally {
    await browser.close()
    await server.close()
}
