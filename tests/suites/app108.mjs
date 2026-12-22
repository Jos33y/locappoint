// 1.0.8: the Android app. Installed from Google Play it never points at another download (Play's rule);
// calls ring on their own channel with our own ring; the phone apps do not offer screen sharing; Tecno,
// Infinix and itel phones are told how to keep notifications coming.

import fs from 'node:fs'
import path from 'node:path'
import { settle } from './settle.mjs'

export default async ({ browser, url, check, root }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')

    // ---------- The native side ----------
    const plugin = read('android/app/src/main/java/com/locappoint/app/LocaDevicePlugin.java')
    check(/@CapacitorPlugin\(name = "LocaDevice"\)/.test(plugin) && /getInstallSourceInfo/.test(plugin) && /getInstallerPackageName/.test(plugin), 'the plugin reads where the app came from, on old and new Android')
    check(/Build\.MANUFACTURER/.test(plugin) && /ACTION_APPLICATION_DETAILS_SETTINGS/.test(plugin), 'and who made the phone, with a way into the app\'s settings')
    const main = read('android/app/src/main/java/com/locappoint/app/MainActivity.java')
    check(/registerPlugin\(LocaDevicePlugin\.class\);\s*super\.onCreate/.test(main), 'the plugin is registered before the bridge starts')
    const wav = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'res', 'raw', 'ring.wav'))
    check(wav.slice(0, 4).toString() === 'RIFF' && wav.slice(8, 12).toString() === 'WAVE' && wav.length < 120000, `our own ring, a small WAV (${wav.length} bytes)`)
    const push = read('src/services/push.js')
    check(/id: 'calls'[^\n]*importance: 5[^\n]*sound: 'ring'/.test(push) && /id: 'bookings'/.test(push), 'the app makes a Calls channel that rings, beside Bookings')
    const fcm = read('supabase/functions/notify/fcm.ts')
    check(/visit_call'\s*\? \{ ttl: '60s' \}/.test(fcm) && /channel_id: 'calls', sound: 'ring'/.test(fcm) && /channel_id: 'bookings'/.test(fcm), 'a call goes to the Calls channel and expires in a minute; the rest stays on Bookings')
    const stage = read('src/components/call/CallStage.jsx')
    check(/const canShare = \(\) => [^\n]*!isNative\(\)/.test(stage), 'screen sharing is a computer thing for now')

    const device = read('src/services/device.js')
    check(/const PLAY = 'com\.android\.vending'/.test(device) && /\/\\b\(tecno\|infinix\|itel\)\\b\/i/.test(device), 'Play is com.android.vending; Tecno, Infinix and itel by whole name')

    // The azure badge (doc 30) on the phone and on the download page.
    const icon = read('public/brand/loca-app-icon-azure.svg')
    check(/fill="#2D7FF0"/.test(icon) && (icon.match(/fill="#FFFFFF"/g) || []).length === 2 && /fill="#E89A3E"/.test(icon), 'the azure badge: azure ground, white ring and slot, amber head')
    check((read('src/pages/app/AppDownload.jsx').match(/loca-app-icon-azure\.svg/g) || []).length === 2, 'the download page shows it, top and bottom')
    const dens = ['ldpi', 'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']
    check(dens.every((d) => ['ic_launcher', 'ic_launcher_round', 'ic_launcher_background', 'ic_launcher_foreground'].every((n) => fs.existsSync(path.join(root, 'android', 'app', 'src', 'main', 'res', `mipmap-${d}`, `${n}.png`)))), 'every density has the launcher icon')

    // ---------- What people see ----------
    if (!browser) return
    const open = async (route, extra = '', vw = 390, vh = 844) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await settle(page, 500)
        return page
    }
    const notice = (p) => p.evaluate(() => Boolean(document.querySelector('.lc-sys-update')))

    let p = await open('/portal', '&native=android&release=1&installed=1.0.2&phone=play')
    check(!(await notice(p)), 'installed from Google Play: no update notice, Play updates the app')
    await p.close()
    p = await open('/portal', '&native=android&release=1&installed=1.0.2&phone=site')
    check(await notice(p), 'installed from our website: the notice still says a new version is ready')
    await p.close()

    p = await open('/portal/settings', '&native=android&phone=play,TECNO&push=granted')
    let row = await p.evaluate(() => {
        const r = [...document.querySelectorAll('.biz-st__rowtitle')].find((e) => e.textContent.trim() === 'Keep notifications coming')
        const box = r?.closest('.biz-st__row')
        const b = box && [...box.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Open settings')
        return { found: Boolean(r), button: Boolean(b), tall: b ? b.getBoundingClientRect().height : 0, words: box?.textContent || '' }
    })
    check(row.found && row.button && /Battery/.test(row.words) && /No restrictions/.test(row.words), 'a Tecno owner is told how to keep notifications coming, with a way there')
    check(row.tall >= 36, `the button is a real tap (${row.tall}px)`)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Open settings').click())
    check(await p.evaluate(() => window.__locaOpenedSettings === true), 'and it opens the app\'s settings')
    check(p.errors.length === 0, `no errors (${p.errors.join('; ')})`)
    if (process.env.SHOTS) {
        await p.evaluate(() => [...document.querySelectorAll('.biz-st__rowtitle')].find((e) => e.textContent.trim() === 'Keep notifications coming').scrollIntoView({ block: 'center' }))
        await settle(p, 300)
        await p.screenshot({ path: path.join(process.env.SHOTS, 'battery-row.png') })
    }
    await p.close()

    p = await open('/portal/settings', '&native=android&phone=play,samsung&push=granted')
    check(!(await p.evaluate(() => /Keep notifications coming/.test(document.body.textContent))), 'other phones are not told')
    await p.close()
    p = await open('/client/profile', '&native=android&phone=site,Infinix&push=granted&nobiz=1')
    check(await p.evaluate(() => /Keep notifications coming/.test(document.body.textContent)), 'an Infinix client is told too')
    await p.close()

    if (process.env.SHOTS) {
        const d = await open('/app', '&guest=1&nobiz=1&release=1&device=android', 390, 844)
        await d.screenshot({ path: path.join(process.env.SHOTS, 'download-azure.png') })
        await d.close()
    }

    const shareIn = async (extra) => {
        const page = await open('/call/on2', `&room=two&onlinebooking=1${extra}`, 1280, 800)
        await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Join now')?.click())
        await page.waitForFunction(() => Boolean(document.querySelector('.lc-room__controls')), { timeout: 8000 }).catch(() => {})
        const has = await page.evaluate(() => Boolean(document.querySelector('.lc-room__ctl-share')))
        const ready = await page.evaluate(() => Boolean(document.querySelector('.lc-room__controls')))
        await page.close()
        return { has, ready }
    }
    const web = await shareIn('')
    const app = await shareIn('&native=android')
    check(web.ready && app.ready, 'the call opens in both')
    check(!app.has, 'in the app, no Share your screen')
    check(web.has || !web.ready, `in a computer's browser it is still there (${web.has})`)
}
