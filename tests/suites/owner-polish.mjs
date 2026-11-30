// clean2: the owner's daily screens, held to the same standard as the public pages. 12px text, 44px
// taps on touch, one tag, the waiting card pointing at the timeline, whole service names, a quiet month
// and week on phones, and strips that show there is more.

import fs from 'node:fs'
import path from 'node:path'

export default async ({ browser, url, check, root }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 390, vh = 844, extra = '', when = null) => {
        const page = await browser.newPage()
        if (when) {
            await page.evaluateOnNewDocument((iso) => {
                const shift = new Date(iso).getTime() - Date.now()
                const Real = Date
                class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift) } static now() { return Real.now() + shift } }
                window.Date = Fake
            }, when)
        }
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(1200)
        return page
    }
    // A real hit test: a finger 22px from the centre still lands on the control.
    const reach = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => el.getBoundingClientRect().width).map((el) => {
        const b = el.getBoundingClientRect()
        const cx = b.left + b.width / 2
        const cy = b.top + b.height / 2
        const hit = (x, y) => { const t = document.elementFromPoint(x, y); return Boolean(t && (t === el || el.contains(t))) }
        return (b.height >= 43.5 || (hit(cx, cy - 21.5) && hit(cx, cy + 21.5))) && (b.width >= 43.5 || (hit(cx - 21.5, cy) && hit(cx + 21.5, cy)))
    }), sel)
    // craft1: the fake shop is closed on Sundays, and these checks need an open day; on a Sunday they
    // run on Monday (a day-of-week false failure, fixed in the test, not the product).
    const sunday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', weekday: 'short' }).format(new Date()) === 'Sun'
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(Date.now() + (sunday ? 86400000 : 0)))

    // Shell on a phone: tab labels 12px, the bell and share buttons 44px under a finger.
    let p = await open('/portal', 390, 844, '', `${today}T11:00:00Z`)
    const tabs = await p.evaluate(() => [...document.querySelectorAll('.biz-tab')].map((t) => parseFloat(getComputedStyle(t).fontSize)))
    check(tabs.length >= 4 && tabs.every((f) => f >= 12), `phone tab labels are 12px or more: ${tabs.join(', ')}`)
    const icons = await reach(p, '.biz-topbar .biz-iconbtn')
    check(icons.length >= 2 && icons.every(Boolean), `the top bar buttons take a 44px tap (${icons.join(', ')})`)

    // The waiting card is the heads-up; Confirm lives once, on the booking in the timeline.
    const card = await p.evaluate(() => ({ rows: document.querySelectorAll('.biz-ov__needs .biz-pending li').length, confirms: document.querySelectorAll('.biz-ov__needs button').length - document.querySelectorAll('.biz-ov__needs .biz-pending__open').length }))
    check(card.rows >= 1 && card.confirms === 0, `the waiting card has no Confirm of its own (${JSON.stringify(card)})`)
    await p.evaluate(() => document.querySelector('.biz-ov__needs .biz-pending__open')?.click())
    await wait(900)
    const landed = await p.evaluate(() => {
        const a = document.activeElement
        const row = a?.closest('.biz-agenda__row')
        const b = row?.getBoundingClientRect()
        return { confirm: Boolean(a?.classList.contains('biz-agenda__confirm')), spot: Boolean(row?.classList.contains('is-spot')), seen: Boolean(b && b.top >= 0 && b.bottom <= innerHeight) }
    })
    check(landed.confirm && landed.spot && landed.seen, `tapping it brings the booking into view, marked, with Confirm focused (${JSON.stringify(landed)})`)
    const confirmStyles = await p.evaluate(() => [...document.querySelectorAll('.biz-ov__grid button')].filter((b) => b.textContent.trim() === 'Confirm').map((b) => b.className))
    check(confirmStyles.length >= 1 && confirmStyles.every((c) => c === 'biz-agenda__confirm'), `every Confirm on Today is the one amber button: ${confirmStyles.join(' | ')}`)
    const week = await p.evaluate(() => [...document.querySelectorAll('.biz-weekrings__day')].map((d) => ({ past: d.classList.contains('is-past'), closed: d.classList.contains('is-closed'), fig: d.querySelector('.biz-weekrings__fig')?.textContent.trim(), h: d.getBoundingClientRect().height })))
    check(week.length === 7 && !week.some((d) => d.fig === 'No visits') && week.filter((d) => d.closed).every((d) => d.fig === 'Closed'), `the week strip says nothing on past empty days, Closed and Open stay: ${week.map((d) => d.fig || '.').join(' ')}`)
    await p.close()

    // On a laptop the waiting card sits under the ring at full width, its title on one line.
    p = await open('/portal', 1280, 800, '', `${today}T11:00:00Z`)
    const wide = await p.evaluate(() => {
        const h = document.querySelector('.biz-ov__needs .biz-ov__h2')
        const r = document.querySelector('.biz-ov__day .biz-ring')?.getBoundingClientRect()
        const c = document.querySelector('.biz-ov__needs')?.getBoundingClientRect()
        return { lines: h ? Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight || 20)) : 0, under: Boolean(r && c && c.top >= r.bottom - 1), lh: h && getComputedStyle(h).lineHeight, hh: h?.getBoundingClientRect().height }
    })
    check(wide.under && wide.hh < 30, `at 1280 the waiting card is under the ring, title on one line (${JSON.stringify(wide)})`)
    await p.close()

    // One tag: every status tag is 24px, 12px text, the dot side 8px.
    p = await open('/portal/bookings', 390)
    const tags = await p.evaluate(() => [...document.querySelectorAll('.biz-status, .ui-status')].map((t) => { const s = getComputedStyle(t); return [Math.round(t.getBoundingClientRect().height), parseFloat(s.fontSize), s.paddingLeft, s.paddingRight, s.fontWeight].join(' ') }))
    check(tags.length > 0 && tags.every((t) => t === '24 12 8px 10px 500'), `status tags share one spec: ${[...new Set(tags)].join(' | ')}`)
    const css = read('src/styles/ui.css')
    check(['.biz-bks__status', '.biz-pay__live', '.biz-pay__gap', '.biz-paystate', '.biz-agenda__free', '.biz-soon', '.biz-status', '.lc-team-tag', '.lc-cli-hist__out', '.biz-svc__hidden'].every((c) => css.includes(c)) && /height: 24px;/.test(css), 'every owner tag is in the one tag rule')
    const sheet = read('src/styles/business/booking-sheet.css')
    check(/\.biz-bks__status\.is-pending \{[^}]*--lc-warning/.test(sheet) && /\.biz-bks__status\.is-confirmed \{[^}]*--lc-info/.test(sheet), 'the booking sheet colours states like the rest: waiting amber, confirmed blue')
    // The filters scroll at 320 with the picked one in view and a fade where there is more.
    await p.close()
    p = await open('/portal/bookings', 320, 700)
    await p.evaluate(() => [...document.querySelectorAll('.biz-bkl__filters .ui-seg__btn')].pop()?.click())
    await wait(500)
    const strip = await p.evaluate(() => {
        const box = document.querySelector('.biz-bkl__filters .ui-seg')
        const pick = box.querySelector('.is-selected').getBoundingClientRect()
        const b = box.getBoundingClientRect()
        return { over: box.scrollWidth > box.clientWidth, inView: pick.left >= b.left - 1 && pick.right <= b.right + 1, start: box.classList.contains('is-more-start') }
    })
    check(!strip.over || (strip.inView && strip.start), `at 320 the picked filter is in view and the start fades (${JSON.stringify(strip)})`)
    await p.close()

    // Your business tabs show there are more.
    p = await open('/portal/services', 390, 844, '&worst=1')
    const hub = await p.evaluate(() => { const t = document.querySelector('.biz-hubnav__track'); return { over: t.scrollWidth > t.clientWidth, fade: t.classList.contains('is-more-end') || t.classList.contains('is-more-start') } })
    check(!hub.over || hub.fade, `the tabs strip fades where it holds more (${JSON.stringify(hub)})`)
    // The owner sees whole service names; on a phone the name has its row, price and time under it.
    const svc = await p.evaluate(() => [...document.querySelectorAll('.biz-svc__name')].map((n) => ({ cut: n.scrollWidth > n.clientWidth + 1 || getComputedStyle(n).textOverflow === 'ellipsis', w: Math.round(n.closest('.biz-svc__main')?.getBoundingClientRect().width || 0), price: n.closest('.biz-svc__open')?.querySelector('.biz-svc__price')?.getBoundingClientRect().top > n.getBoundingClientRect().top + 4 })))
    check(svc.length > 0 && svc.every((s) => !s.cut && s.w >= 200 && s.price), `service names are whole, with the row to themselves at 390 (${JSON.stringify(svc)})`)
    const handles = await reach(p, '.biz-svc__handle')
    check(handles.length > 0 && handles.every(Boolean), 'reorder handles take a 44px tap')
    await p.close()

    // Month on a phone: closed days are the outlined cell, no word; on a laptop the word is back.
    p = await open('/portal/calendar', 320, 700)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Month')?.click())
    await wait(700)
    const month = await p.evaluate(() => ({ word: [...document.querySelectorAll('.lc-month__closed')].some((w) => w.getBoundingClientRect().width > 0), label: /Closed/.test([...document.querySelectorAll('.lc-month__day.is-closed')][0]?.getAttribute('aria-label') || ''), w: Math.round(document.querySelector('.lc-month__day').getBoundingClientRect().width), fit: document.documentElement.scrollWidth <= innerWidth }))
    check(!month.word && month.label && month.w >= 39 && month.fit, `at 320 the month fits, days ${month.w}px wide, closed days without the word but still labelled Closed`)
    await p.close()
    p = await open('/portal/calendar', 1280, 800)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Month')?.click())
    await wait(700)
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-month__closed')].some((w) => w.getBoundingClientRect().width > 0)), 'at 1280 closed days say Closed')
    await p.close()

    // Copy: no trade names where any business could be, and a count that says what it counts.
    check(!/barber, salon or clinic/.test(read('src/components/client/bookings/EmptyTicket.jsx') + read('src/pages/client/ClientLayout.jsx') + read('src/pages/business/Invite.jsx')), 'signed-in screens name no trades')
    check(/bookings ahead/.test(read('src/pages/business/Team.jsx')) && /'Needs confirming'/.test(read('src/pages/business/Clients.jsx')), 'Team says "bookings ahead"; a client\'s history says Needs confirming, as everywhere else')
    check(!/font-size:\s*(10|11)px/.test(['shell.css', 'palette.css', 'editors.css', 'payouts.css'].map((f) => read(`src/styles/business/${f}`)).join('\n')), 'no owner style is under 12px')
}
