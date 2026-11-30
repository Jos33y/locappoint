// ring1: a call through LocAppoint rings in any open LocAppoint tab, on any page: "Ana Silva is
// calling" with Answer and Not now and a soft ring. It stops when answered (here or elsewhere), put
// off, hung up or after 45 seconds, and an unanswered call leaves "Missed call" in the bell.

import fs from 'node:fs'
import path from 'node:path'
import { settle } from './settle.mjs'

export default async ({ browser, url, check, root }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (route, extra = '', vw = 1280, vh = 900) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await settle(page, 300)
        return page
    }
    const card = (p) => p.evaluate(() => {
        const c = document.querySelector('.lc-ring')
        if (!c) return null
        const r = c.getBoundingClientRect()
        return {
            role: c.getAttribute('role'),
            title: c.querySelector('.lc-ring__title')?.textContent || '',
            line: c.querySelector('.lc-ring__line')?.textContent || '',
            buttons: [...c.querySelectorAll('button')].map((b) => [b.textContent.trim(), Math.round(b.getBoundingClientRect().height)]),
            left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), vw: innerWidth,
            z: Number(getComputedStyle(c).zIndex),
        }
    })
    const press = (p, label) => p.evaluate((l) => [...document.querySelectorAll('.lc-ring button')].find((b) => b.textContent.trim() === l)?.click(), label)
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const until = (p, fn, ms = 4000) => p.waitForFunction(fn, { timeout: ms }).then(() => true).catch(() => false)

    // A call already ringing when the page opens, on Today.
    let p = await open('/portal', '&ring=1')
    let c = await card(p)
    check(c && c.role === 'alertdialog' && c.title === 'Ana Silva is calling', `an open tab shows who is calling: ${JSON.stringify(c)}`)
    check(c?.line === 'About Haircut at 15:00. Through LocAppoint, no numbers.', `it says what the call is about: ${c?.line}`)
    check(JSON.stringify(c?.buttons.map((b) => b[0])) === '["Not now","Answer"]' && c.buttons.every((b) => b[1] === 36), `Not now and Answer, 36 with a mouse: ${JSON.stringify(c?.buttons)}`)
    check(c && c.right === c.vw - 16 && c.top <= 16 && c.z >= 600, `on a computer the card sits at the top right, above sheets and toasts: ${JSON.stringify(c)}`)
    check(await until(p, () => document.title === 'Ana Silva is calling', 3500), 'the tab title says who is calling')
    await press(p, 'Not now')
    check(await until(p, () => !document.querySelector('.lc-ring')), 'Not now puts the card away')
    const declined = await rpcs(p, 'call_ring_end')
    check(declined.length === 1 && declined[0].p_reason === 'declined', `Not now tells the server, for this person only: ${JSON.stringify(declined)}`)
    check(await p.evaluate(() => document.title !== 'Ana Silva is calling'), 'the tab title is the page again')

    // A call that comes in while the page is open, then answered on another tab or device.
    await p.evaluate(() => window.__ringNow())
    check(await until(p, () => Boolean(document.querySelector('.lc-ring'))), 'a new call shows at once, without a reload')
    await p.evaluate(() => window.__ringEnd('answered'))
    check(await until(p, () => !document.querySelector('.lc-ring')), 'answered elsewhere, the card goes on this tab too')
    await p.evaluate(() => window.__ringNow())
    await until(p, () => Boolean(document.querySelector('.lc-ring')))
    await p.evaluate(() => window.__ringEnd('cancelled'))
    check(await until(p, () => !document.querySelector('.lc-ring')), 'the caller hung up: the card goes')

    // Escape is Not now.
    await p.evaluate(() => window.__ringNow())
    await until(p, () => Boolean(document.querySelector('.lc-ring')))
    await p.keyboard.press('Escape')
    check(await until(p, () => !document.querySelector('.lc-ring')), 'Escape puts the call off')

    // After 45 seconds it stops by itself (here a ring of 2 seconds).
    await p.evaluate(() => { const t = Date.now(); window.__ringNow({ created_at: new Date(t).toISOString(), expires_at: new Date(t + 2000).toISOString() }) })
    check(await until(p, () => Boolean(document.querySelector('.lc-ring'))), 'a short ring shows')
    check(await until(p, () => !document.querySelector('.lc-ring'), 4000), 'it stops when its time is up')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // The soft ring: silent until the person has clicked on the page (the browser's rule), then two
    // notes every 3 seconds while it shows, and quiet once it goes.
    p = await browser.newPage()
    await p.evaluateOnNewDocument(() => {
        window.__notes = 0
        const make = AudioContext.prototype.createOscillator
        AudioContext.prototype.createOscillator = function () { window.__notes += 1; return make.call(this) }
    })
    await p.setViewport({ width: 1280, height: 900 })
    await p.goto(`${url}/?path=${encodeURIComponent('/portal')}`, { waitUntil: 'networkidle0' })
    await settle(p, 300)
    await p.mouse.click(640, 600)
    await p.evaluate(() => window.__ringNow())
    check(await until(p, () => window.__notes >= 2, 3000), 'after a click on the page, the call rings')
    await wait(3200)
    const rang = await p.evaluate(() => window.__notes)
    check(rang >= 4, `it rings again every 3 seconds: ${rang} notes`)
    await p.evaluate(() => window.__ringEnd('answered'))
    await wait(3500)
    check(await p.evaluate((n) => window.__notes <= n + 2, rang), 'and stops when the call is answered')
    await p.close()

    // Answer opens the call and goes straight in by voice; the ring stops for the whole side.
    p = await open('/portal/calendar', '&ring=1&callkind=visit&room=alone')
    await press(p, 'Answer')
    check(await until(p, () => window.__path === '/call/on2'), 'Answer opens the call')
    check(await until(p, () => window.__calls.some((c) => c[0] === 'fn' && c[1] === 'call' && c[2]?.action === 'join' && c[2]?.way === 'audio'), 5000), 'and joins it by voice, with no lobby to pass')
    const answered = await rpcs(p, 'call_ring_end')
    check(answered.length === 1 && answered[0].p_reason === 'answered', `Answer tells the server: ${JSON.stringify(answered)}`)
    check(!(await card(p)), 'the card is gone in the call')
    await p.close()

    // Never over a call page; never for someone signed out.
    p = await open('/call/on2', '&ring=1&callkind=visit')
    check(!(await card(p)), 'no card over a call page')
    await p.close()
    p = await open('/femtos-barbearia', '&ring=1&guest=1&nobiz=1')
    check(!(await card(p)), 'no card for someone signed out')
    await p.close()

    // A phone: inside the screen, 44 taps, under the status bar.
    p = await open('/client', '&ring=1', 390, 844)
    c = await card(p)
    check(c && c.left >= 8 && c.right <= c.vw - 8 && Math.abs((c.left + c.right) / 2 - c.vw / 2) <= 1 && c.buttons.every((b) => b[1] >= 44), `on a phone the card sits at the top centre with 44 taps: ${JSON.stringify(c)}`)
    await p.close()

    // The caller leaves before anyone answers: the other side stops ringing and has a missed call.
    p = await open('/call/on2', '&callkind=visit&room=alone')
    await p.evaluate(() => window.__ringNow({ recipient_user: 'staff-1' }))
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Call /.test(b.textContent.trim()))?.click())
    await until(p, () => Boolean(document.querySelector('[aria-label="Leave the call"]')), 6000)
    await p.evaluate(() => document.querySelector('[aria-label="Leave the call"]')?.click())
    check(await until(p, () => window.__calls.some((c) => c[0] === 'fn' && c[1] === 'call' && c[2]?.action === 'hangup'), 5000), 'leaving an unanswered call hangs it up')
    check(await p.evaluate(() => (window.__missed || []).length === 1), 'the other side gets a missed call')
    await p.close()

    // The bell says it, on each side, and opens the booking.
    p = await open('/portal/notifications', '&missed=1')
    let bell = await p.evaluate(() => document.body.innerText)
    check(/Missed call/.test(bell) && /Ana Silva/.test(bell) && /\d\d:\d\d\s+\w{3} \d+\s+\w{3}\s+Missed call/.test(bell) && /About Haircut, \w{3} \d+ \w{3} 15:00\. Through LocAppoint, no numbers\./.test(bell), `the owner's bell: Missed call from Ana Silva about the booking: ${bell.slice(0, 300)}`)
    await p.close()
    p = await open('/client/notifications', '&missed=1&nobiz=1')
    bell = await p.evaluate(() => document.body.innerText)
    check(/Missed call/.test(bell) && /Rui/.test(bell) && /About Beard trim/.test(bell), `the client's bell: Missed call from Rui: ${bell.slice(0, 300)}`)
    await p.close()

    // The caller is told where it rings.
    p = await open('/call/on2', '&callkind=visit')
    check(/It rings wherever Lawrence has LocAppoint open, and on their phone with the app\./.test(await p.evaluate(() => document.body.innerText)), 'the caller is told it rings in LocAppoint and on the phone app')
    await p.close()

    // The server side, read from the source.
    const sql = read('supabase/migrations/ring1.sql')
    const fn = read('supabase/functions/call/index.ts')
    check(/CREATE POLICY call_rings_read_own[\s\S]*USING \(recipient_user = auth\.uid\(\)\)/.test(sql) && /GRANT SELECT ON public\.call_rings TO authenticated/.test(sql), 'each person reads only their own rings')
    check(/expires_at = now\(\) \+ interval '45 seconds'/.test(sql) && /call_rings_one_live[\s\S]*WHERE ended_at IS NULL/.test(sql), 'one live ring per person; calling again rings on for 45 seconds')
    check(/'call_missed'/.test(sql) && /c\.end_reason NOT IN \('cancelled', 'expired'\)/.test(sql), 'only hung up or unanswered rings become missed calls')
    check(/call_ring_stop', \{ p_appointment: entry\.appointment_id, p_side: side, p_reason: 'answered' \}/.test(fn) && /action === 'hangup'/.test(fn), 'joining answers for that side; hanging up stops the other side')
}
