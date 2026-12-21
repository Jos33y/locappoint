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
    check(await p.evaluate(() => [...document.querySelectorAll('.ui-sheet button')].some((b) => /^(Move|Move to another time)$/.test(b.textContent.trim()))), 'a booking with no call still has Move')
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

    // again2: the due ring's states and words.
    const ring = await server.ssrLoadModule(`${root}/src/components/client/home/DueRing.jsx`)
    const base = { last_date: '2026-11-30', due_date: '2026-12-11', gap_days: 21, recent: ['2026-10-19', '2026-11-09', '2026-11-30'] }
    const soon = ring.dueState({ ...base, today: '2026-12-01' })
    check(soon.left === 10 && !soon.due && Math.abs(soon.done - 1 / 11) < 0.01, `ten days to go, a little of the ring filled: ${JSON.stringify(soon)}`)
    check(ring.dueLine({ ...base, today: '2026-12-01' }) === 'Due 11 Dec. Every 3 weeks.', 'the line beside it: when, and how often')
    const today = ring.dueState({ ...base, today: '2026-12-11' })
    const late = ring.dueState({ ...base, today: '2026-12-15' })
    check(today.due && today.left === 0 && today.done === 1 && late.due && late.done === 1, 'due today or past it, the ring is full')
    check(ring.dueLine({ ...base, today: '2026-12-15' }) === 'Due since 11 Dec. Every 3 weeks.' && ring.dueLine({ ...base, recent: ['2026-11-30'], today: '2026-12-01' }) === 'Due 11 Dec.', 'past due says since when; one visit gives no rhythm yet')
    check(ring.everyLabel(28) === 'Every 4 weeks' && ring.everyLabel(7) === 'Every week' && ring.everyLabel(10) === 'Every 10 days', 'how often, in the words people use')

    // review1: the reviewer's business is bookable by its link and listed nowhere; the reviewers are
    // left out of the admin numbers. The database changes each search and admin function by one line,
    // found in its live definition, or stops.
    const sql = read('supabase/migrations/review1.sql')
    check(/'review\.owner@locappoint\.com'/.test(sql) && /'review\.client@locappoint\.com'/.test(sql) && /NEW\.is_review := public\.is_review_user\(NEW\.user_id\)/.test(sql), 'a business owned by a review account is a review business from the start')
    const patched = [...sql.matchAll(/review_patch\('(\w+)'/g)].map((m) => m[1])
    check(['engine_match', 'engine_popular', 'front_board', 'search_ai_context', 'wa_directory', 'admin_pulse'].every((f) => patched.includes(f)) && /RAISE EXCEPTION 'review1: public\.%/.test(sql), `left out of search, the board, popular, the AI search, the WhatsApp directory and admin, or the file stops: ${patched.join(', ')}`)
    check(/\.eq\('is_review', false\)/.test(read('src/services/booking.js')), 'not listed on Browse')
    check(/is_review=eq\.false/.test(read('server/index.mjs')) && /noindex: Boolean\(b\.is_demo \|\| b\.is_review\)/.test(read('server/seo.mjs')), 'not in the sitemap, and its page tells search engines not to index it')
    const seoMod = await server.ssrLoadModule(`${root}/server/seo.mjs`)
    const meta = seoMod.businessMeta({ slug: 'review-studio', business_name: 'LocAppoint Review Studio', category: 'barbershop', city: 'Lagos', country: 'NG', currency: 'NGN', is_review: true }, { services: [] })
    check(meta.noindex === true, 'the review page is marked noindex')

    // review1: a picked value is never cut short with dots; on a small phone it takes a second line and
    // its row keeps one height.
    p = await open('/client', '', 320, 800)
    await until(p, () => document.querySelectorAll('.lc-eng__row .ui-picker-trigger').length >= 2)
    const picks = await p.evaluate(() => [...document.querySelectorAll('.lc-eng__row .ui-picker-trigger')].map((t) => {
        const v = t.querySelector('.ui-picker-value'); const r = t.getBoundingClientRect()
        return { text: v?.textContent, top: Math.round(r.top), h: Math.round(r.height), cut: getComputedStyle(v).textOverflow === 'ellipsis' || v.scrollWidth > v.clientWidth + 1 }
    }))
    const rows = new Map()
    for (const x of picks) rows.set(x.top, [...(rows.get(x.top) || []), x.h])
    check(picks.length >= 4 && picks.every((x) => !x.cut) && [...rows.values()].every((hs) => new Set(hs).size === 1), `at 320 every picked value is whole and each row is one height: ${JSON.stringify(picks)}`)
    await p.close()
}
