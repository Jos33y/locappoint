// craft1: we walk the product before anyone else does. Everyday jobs on a phone, done the way a
// first-time user would (tap the words on screen), each with a most-taps budget; then the craft rules:
// two navs that look like their side, buttons that fit their words, titles that stop at 28, no 700
// weight, nothing that moves while a screen loads, and the LocAppoint mark on every call screen.

import { settle } from './settle.mjs'

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 390, vh = 844, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.evaluateOnNewDocument(() => {
            window.__shift = 0
            new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value }).observe({ type: 'layout-shift', buffered: true })
        })
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        // speed1: done when the screen stops changing, not after a fixed 1.2 s. The quiet spell is long
        // enough for a late layout shift to land before it is measured.
        await settle(page, 400)
        return page
    }

    // A first-time user: find what is on screen by its words or its label (inside an open sheet first),
    // scroll to it if needed, tap it. Returns false when nothing on screen says it.
    const tap = async (p, words) => {
        const found = await p.evaluate((words) => {
            const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' }
            const name = (e) => [e.getAttribute('aria-label'), e.innerText, e.getAttribute('title')].filter(Boolean).join(' | ').replace(/\s+/g, ' ').trim().toLowerCase()
            const sheet = document.querySelector('.ui-sheet')
            const pool = [...(sheet || document).querySelectorAll('button, a[href], [role=button], [role=tab], [role=option], label')].filter((e) => vis(e) && !e.disabled)
            for (const w of words) {
                const lc = w.toLowerCase()
                const hit = pool.filter((e) => name(e).split(' | ').includes(lc))[0] || pool.filter((e) => name(e).includes(lc)).sort((a, b) => name(a).length - name(b).length)[0]
                if (hit) { document.querySelectorAll('[data-craft]').forEach((e) => e.removeAttribute('data-craft')); hit.setAttribute('data-craft', '1'); return true }
            }
            return false
        }, [].concat(words))
        if (!found) return false
        const el = await p.$('[data-craft="1"]')
        await el.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }))
        const box = await el.boundingBox()
        await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        await settle(p)
        return true
    }
    const type = (p, label, text) => p.evaluate((label, text) => {
        const f = [...document.querySelectorAll('input, textarea')].filter((e) => e.getClientRects().length)
            .find((e) => [e.getAttribute('aria-label'), e.placeholder, e.labels && [...e.labels].map((l) => l.innerText).join(' ')].filter(Boolean).join(' ').toLowerCase().includes(label.toLowerCase()))
        if (!f) return false
        const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), 'value').set
        set.call(f, text)
        f.dispatchEvent(new Event('input', { bubbles: true }))
        return true
    }, label, text)
    const sees = (p, re) => p.evaluate((src) => new RegExp(src, 'i').test(document.body.innerText), re.source)

    // The jobs, each a run of taps with a budget. A step that finds nothing fails the job there.
    const JOBS = [
        { job: 'owner confirms the booking that waits', path: '/portal', steps: [['Confirm']], end: /confirmed/, most: 1 },
        { job: 'owner adds a walk-in now', path: '/portal', steps: [['New booking'], { type: ['Client name', 'Walk-in Joao'] }, ['Now'], ['Add booking']], end: /Booking added/, most: 3 },
        { job: 'owner changes a price', path: '/portal', steps: [['More'], ['Services'], ['Haircut']], end: /Price|€/, most: 3 },
        { job: 'owner closes a whole day from the calendar', path: '/portal/calendar', steps: [['Next day'], ['Block time'], ['Whole day'], ['Block this time']], end: /Blocked/, most: 4 },
        { job: 'owner finds closed dates from Block time', path: '/portal/calendar', steps: [['Block time'], ['Add closed dates in Opening hours']], end: /Closed dates/, most: 2 },
        { job: 'owner opens the bookings list on a phone', path: '/portal', steps: [['More'], ['Bookings']], end: /Bookings/, most: 2 },
        { job: 'owner messages a regular who is due back', path: '/portal', steps: [['Clients'], ['Message']], end: /./, most: 2 },
        { job: 'owner shares the booking link', path: '/portal', steps: [['Share your booking link']], end: /Your booking link/, most: 1 },
        { job: 'client books another service at a place they went to', path: '/client/appointments', extra: '&shell=1', steps: [['Past'], ["Open Femtos Barbearia's page"]], end: /Book a service/, most: 2 },
        { job: 'client rates the last visit', path: '/client', extra: '&shell=1', steps: [['Rate'], ['5 stars'], ['Post review']], end: /./, most: 3 },
        { job: 'client switches country', path: '/client', extra: '&shell=1', steps: [['Country: Portugal'], ['Nigeria']], end: /./, most: 2 },
        { job: 'client moves a booking from the email link', path: '/b/tok-1234567890abcdef1234567890abcdef', extra: '&guest=1&guestchat=1', steps: [['Change time'], ['11:00'], ['Continue'], ['Move booking']], end: /moved/, most: 4 },
        { job: 'client cancels from the email link and the page says so', path: '/b/tok-1234567890abcdef1234567890abcdef', extra: '&guest=1&guestchat=1', steps: [['Cancel booking'], ['Cancel booking']], end: /You cancelled/, most: 2 },
    ]
    for (const j of JOBS) {
        const p = await open(j.path, 390, 844, j.extra || '')
        let taps = 0
        let stuck = ''
        for (const step of j.steps) {
            if (step.type) { if (!(await type(p, ...step.type))) { stuck = `no box ${step.type[0]}`; break } continue }
            if (!(await tap(p, step))) { stuck = `nothing says ${step.join(' or ')}`; break }
            taps += 1
        }
        const done = !stuck && (await sees(p, j.end))
        check(done && taps <= j.most && p.errors.length === 0, `walk: ${j.job} in ${taps} taps (budget ${j.most})${stuck ? `, stuck: ${stuck}` : ''}${p.errors.length ? `, errors: ${p.errors[0]}` : ''}`)
        await p.close()
    }

    // The two navs: the owner's is solid and square with New booking in the middle; the client's floats.
    let p = await open('/portal')
    const owner = await p.evaluate(() => { const b = document.querySelector('.biz-tabbar'); const s = getComputedStyle(b); return { radius: s.borderTopLeftRadius, blur: s.backdropFilter, left: Math.round(b.getBoundingClientRect().left), middle: [...b.children].findIndex((e) => e.classList.contains('biz-tab--new')) } })
    check(owner.radius === '0px' && owner.left === 0 && owner.middle === 2 && (owner.blur === 'none' || !owner.blur), `owner phone bar is solid, edge to edge, New booking in the middle: ${JSON.stringify(owner)}`)
    await p.close()
    p = await open('/client', 390, 844, '&shell=1')
    const client = await p.evaluate(() => { const b = document.querySelector('.biz-tabbar'); const s = getComputedStyle(b); const c = document.querySelector('.lc-country .ui-picker-trigger'); const r = c.getBoundingClientRect(); return { radius: parseFloat(s.borderTopLeftRadius), left: Math.round(b.getBoundingClientRect().left), bottom: Math.round(innerHeight - b.getBoundingClientRect().bottom), country: { w: Math.round(r.width), h: Math.round(r.height), label: c.getAttribute('aria-label'), words: c.innerText.trim() } } })
    check(client.radius >= 16 && client.left >= 8 && client.bottom >= 6, `client phone bar floats, rounded, off the edges: ${JSON.stringify(client)}`)
    check(client.country.w === 40 && client.country.h === 40 && client.country.label === 'Country: Portugal', `client country switch is the disc alone, 40px like the bell and account (craft3), named for screen readers: ${JSON.stringify(client.country)}`)
    await p.close()
    for (const [path, extra] of [['/portal', ''], ['/client', '&shell=1']]) {
        p = await open(path, 768, 1024, extra)
        const rail = await p.evaluate(() => { const b = document.querySelector('.biz-tabbar').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), left: Math.round(b.left) } })
        check(rail.w === 80 && rail.h > 600 && rail.left === 0, `${path} at 768: the tabs stand as a rail on the left: ${JSON.stringify(rail)}`)
        await p.close()
    }

    // Buttons fit their words; titles stop at 28 (24 on a phone); no 700; no rise on a page change.
    const SCREENS = [['/portal', ''], ['/portal/calendar', ''], ['/portal/settings', ''], ['/portal/page', ''], ['/client/profile', '&shell=1'], ['/femtos-barbearia', '&guest=1&nobiz=1']]
    for (const [vw, vh] of [[390, 844], [768, 1024], [1280, 900]]) {
        for (const [path, extra] of SCREENS) {
            p = await open(path, vw, vh, extra)
            const r = await p.evaluate((vw) => {
                const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
                const wide = [...document.querySelectorAll('.ui-btn')].filter(vis).filter((b) => {
                    if (b.closest('.ui-sheet, nav, .biz-sidebar, form, .auth-card')) return false
                    const w = b.getBoundingClientRect().width
                    const range = document.createRange(); range.selectNodeContents(b)
                    const words = range.getBoundingClientRect().width
                    return w > 360 || (vw < 560 && w > Math.max(words * 2.2, words + 160) && !b.closest('.lc-door__book'))
                }).map((b) => `${b.innerText.trim()} ${Math.round(b.getBoundingClientRect().width)}`)
                const h1 = [...document.querySelectorAll('h1')].filter(vis).map((h) => Math.round(parseFloat(getComputedStyle(h).fontSize)))
                const heavy = [...document.querySelectorAll('body *')].filter((e) => vis(e) && getComputedStyle(e).fontWeight === '700' && e.innerText?.trim()).map((e) => e.className + '').slice(0, 3)
                const page = document.querySelector('.biz-page')
                return { wide, h1, heavy, rise: page ? getComputedStyle(page).animationName : 'none', shift: Math.round(window.__shift * 1000) / 1000 }
            }, vw)
            const cap = path.startsWith('/femtos') ? 34 : vw < 560 ? 24 : 28
            check(r.wide.length === 0, `${path} at ${vw}: buttons fit their words (${r.wide.join(', ')})`)
            check(r.h1.every((s) => s <= cap), `${path} at ${vw}: titles stop at ${cap} (${r.h1.join(', ')})`)
            check(r.heavy.length === 0, `${path} at ${vw}: no 700 weight (${r.heavy.join(', ')})`)
            check(r.rise === 'none', `${path} at ${vw}: no rise on a page change (${r.rise})`)
            // Today holds a placeholder until its bookings land, so it is held to the same line as the rest
            // on any day of the week (open, closed, evening).
            check(r.shift < 0.05, `${path} at ${vw}: nothing moves while it loads (shift ${r.shift})`)
            await p.close()
        }
    }

    // The booking form says why it needs a phone; the calendar's Block time sits on the date row.
    p = await open('/femtos-barbearia', 390, 844, '&guest=1&nobiz=1')
    await tap(p, ['Beard trim']); await tap(p, ['Tomorrow']); await tap(p, ['10:00']); await tap(p, ['Continue'])
    check(await sees(p, /So the business can reach you about this booking\. Only they see it\./), 'booking form: the phone hint says it is needed and who sees it')
    await p.close()
    p = await open('/portal/calendar')
    const row = await p.evaluate(() => { const b = document.querySelector('.biz-datenav__block').getBoundingClientRect(); const s = document.querySelector('.biz-datenav__step').getBoundingClientRect(); return { sameRow: Math.abs(b.top - s.top) < 8, w: Math.round(b.width) } })
    check(row.sameRow && row.w <= 48, `calendar at 390: Block time sits on the date row as its icon: ${JSON.stringify(row)}`)
    await p.close()

    // craft2: actions on a 10px corner (8px small); on the page nothing casts a shadow, only what floats.
    p = await open('/portal/settings')
    const shape = await p.evaluate(() => {
        const drop = (e) => { const s = getComputedStyle(e).boxShadow; return s !== 'none' && s.split(/,(?![^(]*\))/).some((part) => !/inset/.test(part)) }
        const btn = [...document.querySelectorAll('.ui-btn--secondary')].find((b) => b.getClientRects().length)
        return { radius: btn && getComputedStyle(btn).borderTopLeftRadius, small: btn?.classList.contains('ui-btn--sm'), drop: btn && drop(btn) }
    })
    check(shape.radius === (shape.small ? '8px' : '10px') && !shape.drop, `secondary button: ${shape.radius} corner, flat with a 1px edge, no drop shadow: ${JSON.stringify(shape)}`)
    await p.close()
    p = await open('/portal/calendar', 1280, 900)
    const flat = await p.evaluate(() => {
        const drop = (e) => { const s = getComputedStyle(e).boxShadow; return s !== 'none' && s.split(/,(?![^(]*\))/).some((part) => !/inset/.test(part)) }
        return ['.biz-navlink.active', '.biz-bizcard', '.biz-seg__btn.is-selected'].map((sel) => [sel, document.querySelector(sel) ? drop(document.querySelector(sel)) : null])
    })
    check(flat.every(([, d]) => d === false), `sidebar and switches sit flat on the page: ${JSON.stringify(flat)}`)
    await p.close()
    p = await open('/portal')
    await tap(p, ['New booking'])
    const sheet = await p.evaluate(() => { const e = document.querySelector('.ui-sheet__panel'); const s = e ? getComputedStyle(e).boxShadow : 'none'; return s !== 'none' })
    const chips = await p.evaluate(() => [...document.querySelectorAll('.biz-day:not(.is-selected), .biz-slot:not(.is-selected), .biz-option')].filter((e) => e.getClientRects().length).some((e) => getComputedStyle(e).boxShadow.split(/,(?![^(]*\))/).some((part) => part.trim() !== 'none' && !/inset/.test(part))))
    check(sheet && !chips, `the sheet floats with its shadow; its days, times and services sit flat (the picked one keeps the azure glow, like the primary button) (sheet ${sheet}, chip drop ${chips})`)
    await p.close()

    // nav1: on a tablet the rail names every place, with More at its foot for the account.
    p = await open('/portal/insights', 820, 1180)
    const rail = await p.evaluate(() => [...document.querySelectorAll('.biz-tabbar .biz-tab')].filter((t) => t.getClientRects().length).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((t) => (t.textContent.trim() || t.getAttribute('aria-label')) + (t.classList.contains('active') ? '*' : '')))
    check(rail.join('|') === 'New booking|Today|Calendar|Bookings|Clients|Business|Money*|Grow|Help|More', `tablet rail: ${rail.join('|')}`)
    await p.close()

    // craft3: precision. One title line for every owner page, tabs under the title, one height per row,
    // one field shape, one reading width, and side marks that never run into a round corner.
    const titleTop = async (path) => {
        const q = await open(path, 1280, 900)
        const r = await q.evaluate(() => {
            const h = document.querySelector('.biz-content h1'); const t = document.querySelector('.biz-hubnav')
            return { top: h ? Math.round(h.getBoundingClientRect().top) : null, tabsShown: Boolean(t) && getComputedStyle(t).display !== 'none', listed: document.querySelectorAll('.biz-sidebar .biz-navsub__link').length }
        })
        await q.close()
        return r
    }
    const tops = {}
    for (const path of ['/portal/bookings', '/portal/clients', '/portal/settings', '/portal/calendar', '/portal/services', '/portal/hours', '/portal/team']) tops[path] = await titleTop(path)
    const firstTop = tops['/portal/bookings'].top
    check(Object.values(tops).every((t) => t.top !== null && Math.abs(t.top - firstTop) <= 2), `every owner page title starts on the same line: ${JSON.stringify(tops)}`)
    // nav1: on a laptop the sidebar lists a hub's pages and the page shows no tabs; on a phone the tabs sit under the title.
    check(['/portal/services', '/portal/hours', '/portal/team'].every((k) => !tops[k].tabsShown && tops[k].listed === 5), `laptop: hub pages listed in the sidebar, not repeated as tabs: ${JSON.stringify(tops['/portal/services'])}`)
    p = await open('/portal/services', 390, 844)
    check(await p.evaluate(() => { const h = document.querySelector('.biz-content h1'); const t = document.querySelector('.biz-hubnav'); const tabs = [...document.querySelectorAll('.biz-hubnav__tab')]; return Boolean(h && t) && t.getBoundingClientRect().top >= h.getBoundingClientRect().bottom && tabs.every((x) => x.getBoundingClientRect().right <= innerWidth) }), 'phone: the tabs sit under the title, all five in view')
    await p.close()

    p = await open('/portal/calendar', 1280, 900)
    const daterow = await p.evaluate(() => [...document.querySelectorAll('.biz-datenav button, .biz-datenav a, .biz-datenav__block')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)))
    check(daterow.length >= 4 && daterow.every((h) => h === 36), `calendar date row: one height with a mouse: ${JSON.stringify(daterow)}`)
    const nav = await p.evaluate(() => [...document.querySelectorAll('.biz-navlink')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)))
    check(nav.length >= 5 && nav.every((h) => h === 36), `sidebar items 36 at 1280 by 900: ${JSON.stringify(nav)}`)
    await p.close()
    p = await open('/portal/calendar', 1280, 760)
    const navShort = await p.evaluate(() => [...document.querySelectorAll('.biz-navlink')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)))
    check(navShort.every((h) => h === 36), `sidebar items stay 36 on a short laptop: ${JSON.stringify(navShort)}`)
    await p.close()

    p = await open('/portal/settings', 1280, 900)
    const fields = await p.evaluate(() => [...new Set([...document.querySelectorAll('.ui-input, .biz-input')].filter((e) => e.getClientRects().length).map((e) => getComputedStyle(e).borderTopLeftRadius))])
    check(fields.length === 1 && fields[0] === '10px', `form fields share one 10px corner: ${JSON.stringify(fields)}`)
    await p.close()
    p = await open('/portal/help', 1280, 900)
    const helpW = await p.evaluate(() => { const k = [...document.querySelectorAll('.lc-help > *')].filter((e) => e.getClientRects().length); return k.length ? Math.max(...k.map((e) => Math.round(e.getBoundingClientRect().width))) : null })
    check(helpW !== null && helpW <= 760, `Help reads at the form width, 760 at most: ${helpW}`)
    await p.close()
    p = await open('/portal/bookings', 1280, 900)
    const bar = await p.evaluate(() => { const r = document.querySelector('.biz-bkl-row.is-pending'); if (!r) return null; const s = getComputedStyle(r, '::before'); return { top: parseFloat(s.top), bottom: parseFloat(s.bottom), radius: s.borderTopRightRadius, shadow: getComputedStyle(r).boxShadow } })
    check(bar && bar.top > 0 && bar.bottom > 0 && bar.radius === '3px' && !/inset 3px/.test(bar.shadow), `the waiting bar is inset with round ends, clear of the card's corner: ${JSON.stringify(bar)}`)
    await p.close()
    p = await open('/portal', 1280, 1400)
    const share = await p.evaluate(() => [...document.querySelectorAll('.biz-share__link, .biz-share__actions .ui-btn')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)))
    const week = await p.evaluate(() => { const w = document.querySelector('.biz-ov__week'); const r = document.querySelector('.biz-ov__week .biz-weekrings'); return w && r ? Math.round(w.getBoundingClientRect().bottom - r.getBoundingClientRect().bottom) : null })
    check(share.length >= 3 && share.every((h) => h === 36), `Today's share row is one 36 row with a mouse: ${JSON.stringify(share)}`)
    check(week !== null && week <= 48, `This week holds no empty space under its rings: ${week}px`)
    await p.close()

    // Every call screen carries the LocAppoint mark.
    const callAt = '/b/' + 'a'.repeat(48) + '/call'
    for (const [extra, what] of [['&callstate=open', 'lobby'], ['&callstate=early', 'notice'], ['&callstate=ended', 'ended notice']]) {
        p = await open(callAt, 390, 844, extra)
        check(await p.evaluate(() => Boolean(document.querySelector('.lc-callbrand[aria-label="LocAppoint"]'))), `call ${what}: the LocAppoint mark is there`)
        await p.close()
    }
}
