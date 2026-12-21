// content2: the screenshots in the guides, taken from the real screens in the test harness at the size
// of a phone and saved to public/guides/shots/<name>.webp (780 by 1400, shown at 390 by 700).
// Run on a machine with Chrome when a screen in a guide changes, then commit the pictures:
//   node scripts/guide-shots.mjs [CHROME_PATH]        every shot
//   node scripts/guide-shots.mjs [CHROME_PATH] hours  one shot by name

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'public', 'guides', 'shots')
const args = process.argv.slice(2)
const chrome = args.find((a) => /chrome|\.exe$|\//i.test(a)) || process.env.CHROME_PATH || '/usr/bin/google-chrome'
const only = args.filter((a) => a !== chrome)

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// Tap the first visible element whose own words are exactly these.
const tapText = async (page, words) => {
    const handle = await page.evaluateHandle((w) => [...document.querySelectorAll('button, a, [role="button"], li, div, span')]
        .find((e) => e.textContent.trim() === w && e.getClientRects().length), words)
    const found = handle.asElement()
    if (!found) throw new Error(`nothing says "${words}"`)
    // The row or button it sits in, so the tap lands where a finger would.
    const el = (await found.evaluateHandle((e) => e.closest('button, a, [role="button"]') || e)).asElement()
    await el.tap()
    await wait(700)
}

// Bring a part of the screen to the top, under the app bar.
const scrollTo = async (page, words) => {
    await page.evaluate((w) => {
        const el = [...document.querySelectorAll('h1, h2, h3')].find((e) => e.textContent.trim() === w)
        if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 72)
    }, words)
    await wait(400)
}

// Each shot: the screen, the switches the harness uses for its sample data, and what to tap first.
export const SHOTS = [
    { name: 'setup-welcome', path: '/portal/setup', query: '&newowner=1&city=lagos' },
    { name: 'services', path: '/portal/services' },
    { name: 'hours', path: '/portal/hours' },
    { name: 'share', path: '/portal/channels' },
    { name: 'booking-sheet', path: '/portal', then: (p) => tapText(p, 'Jameson') },
    { name: 'payments', path: '/portal/payments', query: '&payoutstate=paystack' },
    { name: 'settings', path: '/portal/settings', then: (p) => scrollTo(p, 'Notifications') },
    { name: 'business-page', path: '/femtos-barbearia', query: '&guest=1&nobiz=1' },
    { name: 'booking-time', path: '/femtos-barbearia', query: '&guest=1&nobiz=1', then: async (p) => { await tapText(p, 'Book'); await tapText(p, 'Change time') } },
    { name: 'upcoming', path: '/client/appointments', query: '&paidbooking=1' },
    { name: 'online', path: '/client/appointments', query: '&onlinebooking=1' },
    { name: 'report', path: '/client/appointments', query: '&paidbooking=1', then: (p) => tapText(p, 'Report a problem') },
]

const run = async () => {
    const server = await createServer({ configFile: path.join(root, 'tests', 'harness', 'vite.config.mjs'), logLevel: 'error' })
    await server.listen()
    const url = server.resolvedUrls.local[0].replace(/\/$/, '')
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    try {
        fs.mkdirSync(out, { recursive: true })
        for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.name))) {
            const page = await browser.newPage()
            await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
            await page.setViewport({ width: 390, height: 700, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
            await page.goto(`${url}/?path=${encodeURIComponent(shot.path)}${shot.query || ''}`, { waitUntil: 'networkidle0' })
            await page.evaluate(() => document.fonts.ready)
            await wait(900)
            if (shot.then) await shot.then(page)
            await wait(400)
            await page.screenshot({ path: path.join(out, `${shot.name}.webp`), type: 'webp', quality: 82 })
            await page.close()
            console.log(`  ${shot.name}.webp`)
        }
    } finally {
        await browser.close()
        await server.close()
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run()
