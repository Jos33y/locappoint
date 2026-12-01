// polish1: the App errors list's chart and columns, no moving a booking while its call can run, one
// button look on the manage link with Add to calendar behind one button, and Lisboa in the picker.

import fs from 'node:fs'
import path from 'node:path'
import { settle } from './settle.mjs'

export default async ({ browser, url, check, root, server }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    const open = async (route, extra = '', vw = 1280, vh = 800) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await settle(page, 300)
        return page
    }
    const until = (p, fn, ms = 5000) => p.waitForFunction(fn, { timeout: ms }).then(() => true).catch(() => false)

    // 1. App errors: the list's chart is the panel's, thin bars on a base line, and the short columns
    //    keep their widths with the panel open.
    let p = await open('/admin-shell/errors', '&guest=1&err=g1', 1280, 900)
    await until(p, () => document.querySelectorAll('.al-table--err tbody tr').length > 0)
    const list = await p.evaluate(() => {
        const s = document.querySelector('.al-table--err tbody .er-spark svg')
        const bars = [...s.querySelectorAll('rect')].filter((r) => getComputedStyle(r).fill !== 'none').map((r) => Number(r.getAttribute('width')))
        const cols = [...document.querySelectorAll('.al-table--err thead th')].filter((th) => th.offsetParent).map((th) => [th.textContent, Math.round(th.getBoundingClientRect().width)])
        return { base: !!s.querySelector('.er-spark__base'), w: Number(s.getAttribute('width')), bars, cols, panel: !!document.querySelector('.al.is-beside') }
    })
    check(list.base && list.w === 98 && list.bars.length > 0 && list.bars.every((b) => b <= 3), `the list's chart has thin bars on a base line, like the panel's: ${JSON.stringify(list)}`)
    const chart = list.cols.find(([t]) => t === 'Last 14 days')
    const times = list.cols.find(([t]) => t === 'Times')
    check(list.panel && chart && chart[1] === 122 && times && times[1] === 72, `with the panel open the chart and Times keep their widths: ${JSON.stringify(list.cols)}`)
    await p.close()

    // 2. While a room call can run, the owner's sheet offers no Move.
    p = await open('/portal?booking=c1', '&callsoon=on', 390, 844)
    await until(p, () => document.querySelector('.ui-sheet'))
    const moves = await p.evaluate(() => [...document.querySelectorAll('.ui-sheet button')].filter((b) => /^(Move|Move to another time)$/.test(b.textContent.trim())).length)
    const live = await p.evaluate(() => document.querySelector('.ui-sheet') !== null)
    check(live && moves === 0, `no Move while the call is on: ${moves}`)
    await p.close()
    p = await open('/portal?booking=p1', '', 390, 844)
    await until(p, () => document.querySelector('.ui-sheet'))
    check(await p.evaluate(() => [...document.querySelectorAll('.ui-sheet button')].some((b) => b.textContent.trim() === 'Move')), 'a booking with no call still has Move')
    await p.close()

    // 3. The manage link: four equal buttons, two to a row, then Cancel on its own; Add to calendar
    //    offers the two calendars.
    for (const w of [390, 320]) {
        p = await open('/b/tok-1234567890abcdef1234567890abcdef', '&guest=1&guestchat=1', w, 800)
        await until(p, () => document.querySelectorAll('.lc-cl-bk__actions .ui-btn').length >= 4)
        const acts = await p.evaluate(() => [...document.querySelectorAll('.lc-cl-bk__actions .ui-btn')].map((b) => {
            const r = b.getBoundingClientRect(); const c = b.querySelector('.ui-btn__content').getBoundingClientRect(); const s = b.querySelector('svg')
            return { t: b.textContent.replace(/\d+$/, '').trim(), w: Math.round(r.width), h: Math.round(r.height), cls: b.className, fits: c.right <= r.right - 8 && c.left >= r.left + 8, icon: s ? Math.round(s.getBoundingClientRect().width) : 0 }
        }))
        const four = acts.filter((a) => /ui-btn--secondary/.test(a.cls))
        check(four.map((a) => a.t).join() === 'Chat,Get directions,Change time,Add to calendar' && new Set(four.map((a) => a.w)).size === 1 && four.every((a) => a.h === 44 && a.fits && a.icon === 18), `at ${w}: Chat, Get directions, Change time, Add to calendar, one size, words and icons whole: ${JSON.stringify(acts)}`)
        check(acts[acts.length - 1].t === 'Cancel booking' && /lc-cl-bk__cancel/.test(acts[acts.length - 1].cls), `at ${w}: Cancel booking stays last`)
        check(!(await p.$('.lc-cal__btn')), `at ${w}: no second button look for the calendar`)
        if (w === 390) {
            await p.evaluate(() => [...document.querySelectorAll('.lc-cl-bk__actions .ui-btn')].find((b) => b.textContent.trim() === 'Add to calendar').click())
            check(await until(p, () => /Google Calendar/.test(document.querySelector('.ui-sheet')?.textContent || '') && /Apple or Outlook/.test(document.querySelector('.ui-sheet')?.textContent || '')), 'Add to calendar offers Google Calendar and Apple or Outlook')
        }
        check(p.errors.length === 0, `no page errors at ${w}: ${p.errors.join(' | ')}`)
        await p.close()
    }

    // 4. The Lisbon municipality reads Lisboa in the picker and is still saved as Lisbon.
    const loc = await server.ssrLoadModule(`${root}/src/constants/locations.js`)
    const lis = loc.townsIn('PT', 'Lisboa').find((t) => t.value === 'Lisbon')
    check(lis && lis.label === 'Lisboa' && loc.firstTown('PT', 'Lisboa') === 'Lisbon', `the picker says Lisboa and saves Lisbon: ${JSON.stringify(lis)}`)
    check(/Adds a Get directions button to your page/.test(read('src/pages/business/BusinessPage.jsx')), 'the owner hint names the button as clients see it')

    // P17: the empty ticket once, on Bookings. Home goes straight to the search; someone who has been
    // before reads that nothing is coming up.
    p = await open('/client', '&nobookings=1', 390, 844)
    await until(p, () => /What do you need\?/.test(document.body.innerText))
    check(await p.evaluate(() => !document.querySelector('.lc-cl-empty')), 'Home shows no empty ticket; the search is the first thing')
    await p.close()
    p = await open('/client/appointments', '&nobookings=1', 390, 844)
    await until(p, () => !!document.querySelector('.lc-cl-empty'))
    check(await p.evaluate(() => /Nothing booked yet/.test(document.querySelector('.lc-cl-empty')?.textContent || '')), 'Bookings, never booked: Nothing booked yet')
    await p.close()
    check(/before \? 'Nothing coming up' : 'Nothing booked yet'/.test(read('src/components/client/bookings/EmptyTicket.jsx')) && /<EmptyTicket before=\{groups\.past\.length > 0\} \/>/.test(read('src/pages/client/MyAppointments.jsx')), 'Bookings, with past visits: Nothing coming up')
}
