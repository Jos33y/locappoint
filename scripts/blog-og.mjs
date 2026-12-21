// content1b, content2: draws each page's link preview (src/pages/app/blog/OgCard.jsx), 1200 by 630,
// and saves it next to the page: public/blog/og, public/guides/og, public/og. Run on a machine with Chrome when a post's title or
// figures change, then commit the pictures:  node scripts/blog-og.mjs [CHROME_PATH]
// Windows: node scripts/blog-og.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe"

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'
import { loadAll } from './content-html.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const chrome = process.argv[2] || process.env.CHROME_PATH || '/usr/bin/google-chrome'

const server = await createServer({ configFile: path.join(root, 'tests', 'harness', 'vite.config.mjs'), logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
try {
    const { posts, guides, pages } = loadAll()
    for (const post of [...posts, ...guides, ...Object.values(pages)]) {
        // The card sits where the page says it does: /blog/og/x.png, /guides/og/x.png, /og/help.png.
        const file = path.join(root, 'public', ...post.image.split('/').filter(Boolean))
        fs.mkdirSync(path.dirname(file), { recursive: true })
        const kind = post.path.split('/')[1] === post.slug ? 'page' : post.path.split('/')[1]
        const page = await browser.newPage()
        await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 })
        await page.goto(`${url}/?path=${encodeURIComponent(`/og/${kind}/${post.slug}`)}`, { waitUntil: 'networkidle0' })
        await page.evaluate(() => document.fonts.ready)
        const card = await page.waitForSelector('.lc-og', { timeout: 10000 })
        await card.screenshot({ path: file })
        await page.close()
        console.log(`  ${post.image}`)
    }
} finally {
    await browser.close()
    await server.close()
}
