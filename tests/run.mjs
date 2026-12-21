import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'
import layout from './suites/layout.mjs'
import shell from './suites/shell.mjs'
import businessPage from './suites/business-page.mjs'
import servicesHours from './suites/services-hours.mjs'
import settings from './suites/settings.mjs'
import emails from './suites/emails.mjs'
import notifications from './suites/notifications.mjs'
import insights from './suites/insights.mjs'
import rebook from './suites/rebook.mjs'
import reviews from './suites/reviews.mjs'
import audit from './suites/audit.mjs'
import overview from './suites/overview.mjs'
import ownerPolish from './suites/owner-polish.mjs'
import clientHome from './suites/client-home.mjs'
import referrals from './suites/referrals.mjs'
import clients from './suites/clients.mjs'
import team from './suites/team.mjs'
import time from './suites/time.mjs'
import addons from './suites/addons.mjs'
import money from './suites/money.mjs'
import hardening from './suites/hardening.mjs'
import apps from './suites/apps.mjs'
import account from './suites/account.mjs'
import push from './suites/push.mjs'
import seo from './suites/seo.mjs'
import admin from './suites/admin.mjs'
import brand from './suites/brand.mjs'
import cities from './suites/cities.mjs'
import pricing from './suites/pricing.mjs'
import payouts from './suites/payouts.mjs'
import pay from './suites/pay.mjs'
import gallery from './suites/gallery.mjs'
import forms from './suites/forms.mjs'
import craft from './suites/craft.mjs'
import ring from './suites/ring.mjs'
import onboard from './suites/onboard.mjs'
import call2 from './suites/call2.mjs'
import polish from './suites/polish.mjs'
import formats from './suites/formats.mjs'
import chat from './suites/chat.mjs'
import engine from './suites/engine.mjs'
import support from './suites/support.mjs'
import blocks from './suites/blocks.mjs'
import reliability from './suites/reliability.mjs'
import verified from './suites/verified.mjs'
import whatsapp from './suites/whatsapp.mjs'
import travel from './suites/travel.mjs'
import status from './suites/status.mjs'
import home from './suites/home.mjs'
import auth from './suites/auth.mjs'
import setup from './suites/setup.mjs'
import legal from './suites/legal.mjs'
import blog from './suites/blog.mjs'
import guides from './suites/guides.mjs'
import links from './suites/links.mjs'
import places from './suites/places.mjs'
import app108 from './suites/app108.mjs'
import pickers from './suites/pickers.mjs'
import browse from './suites/browse.mjs'
import talk from './suites/talk.mjs'
import worlds from './suites/worlds.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const [target = 'quick', filter] = process.argv.slice(2)
const SUITES = { layout: [['layout', layout]], flows: [['shell', shell], ['business page', businessPage], ['services and hours', servicesHours], ['settings', settings], ['notifications', notifications], ['insights', insights], ['rebooking', rebook], ['reviews', reviews], ['business audit', audit], ['overview', overview], ['owner polish', ownerPolish], ['client home', clientHome], ['referrals', referrals], ['clients', clients], ['team', team], ['time', time], ['addons', addons], ['money', money], ['hardening', hardening], ['apps', apps], ['account', account], ['push', push], ['seo', seo], ['admin', admin], ['brand', brand], ['cities', cities], ['pricing', pricing], ['payouts', payouts], ['pay at booking', pay], ['formats', formats], ['chat', chat], ['travel', travel], ['engine', engine], ['support', support], ['blocks', blocks], ['reliability', reliability], ['verified', verified], ['whatsapp', whatsapp], ['status', status], ['home', home], ['auth', auth], ['setup', setup], ['legal', legal], ['blog', blog], ['guides', guides], ['links', links], ['places', places], ['app108', app108], ['pickers', pickers], ['browse', browse], ['contact', talk], ['worlds', worlds], ['gallery', gallery], ['forms', forms], ['craft', craft], ['ring', ring], ['onboard', onboard], ['call2', call2], ['polish', polish]] }
SUITES.emails = [['emails', emails]]
SUITES.all = [...SUITES.flows, ...SUITES.emails, ...SUITES.layout]
SUITES.quick = [...SUITES.flows, ...SUITES.emails, ['layout, 4 key screens', layout]]
const only = target === 'quick' ? 'quick' : filter
// ONLY=engine,support runs just those suites, by name: handy after a fix.
const pick = (process.env.ONLY || '').split(',').map((n) => n.trim()).filter(Boolean)
if (pick.length && SUITES[target]) SUITES[target] = SUITES.all.filter(([name]) => pick.includes(name))

if (!SUITES[target]) {
    console.log(`Unknown suite "${target}". Use quick, flows, emails, layout or all.`)
    process.exit(1)
}

const findBrowser = () => {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    const candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
    ]
    return candidates.find((file) => file && fs.existsSync(file))
}

const executablePath = findBrowser()
if (!executablePath) {
    console.log('No Chrome or Edge found. Set CHROME_PATH to your chrome.exe and run again.')
    process.exit(1)
}

const server = await createServer({ configFile: path.join(here, 'harness', 'vite.config.mjs') })
await server.listen()
const url = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })

const warm = await browser.newPage()
await warm.goto(`${url}/?path=/portal`, { waitUntil: 'networkidle0', timeout: 120000 })
await warm.close()

// speed1: suites run side by side, JOBS at a time (default: one per spare core, 2 to 6), each in its own
// browser context so storage and cookies never leak from one suite into another. Each suite's lines are
// printed together when it ends. JOBS=1 gives the old one-after-another run.
const jobs = Math.max(1, Number(process.env.JOBS) || Math.min(6, Math.max(2, os.cpus().length - 1)))
let failed = 0
const started = Date.now()
const runOne = async ([name, suite]) => {
    let pass = 0
    let fail = 0
    const lines = []
    const check = (ok, message) => {
        if (ok) pass += 1
        else { fail += 1; lines.push(`  FAIL ${message}`) }
    }
    const context = await browser.createBrowserContext()
    // A fresh context has a cold cache: load the app once so a suite's own reloads are as quick as before.
    const warmUp = await context.newPage()
    await warmUp.goto(`${url}/?path=/portal`, { waitUntil: 'networkidle0', timeout: 120000 }).catch(() => {})
    await warmUp.close()
    const own = { newPage: () => context.newPage() }
    const t0 = Date.now()
    try {
        await suite({ browser: own, url, check, only, server, root: path.resolve(here, '..'), cover: path.join(here, 'fixtures', 'cover.jpg') })
    } catch (error) {
        fail += 1
        lines.push(`  FAIL ${name} stopped: ${error.message}`)
    } finally {
        await context.close().catch(() => {})
    }
    failed += fail
    console.log([...lines, `${name}: ${pass} passed, ${fail} failed (${Math.round((Date.now() - t0) / 1000)}s)`].join('\n'))
}
try {
    // The longest suites start first, so the last few minutes are not one long suite running alone.
    const LONG = ['layout', 'admin', 'formats', 'overview', 'engine', 'chat', 'business page', 'pay at booking', 'push', 'craft', 'support', 'money', 'payouts', 'apps', 'reviews']
    const rank = ([name]) => (LONG.includes(name) ? LONG.indexOf(name) : LONG.length)
    const queue = [...SUITES[target]].sort((a, b) => rank(a) - rank(b))
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
        while (queue.length) await runOne(queue.shift())
    }))
} finally {
    await browser.close()
    await server.close()
}

console.log(`Done in ${Math.round((Date.now() - started) / 1000)}s`)
process.exit(failed ? 1 : 0)
