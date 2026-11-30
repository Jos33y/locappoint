// Today as the overview: the Day Ring, this week as rings, reviews and page cards, lunch and closing on the timeline.

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 1272, vh = 800, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(1200)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent?.trim() || '', sel)

    // A page at a set Lisbon time, so what Today shows does not depend on when the tests run.
    const at = async (iso, extra, vw = 1272, vh = 800) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.evaluateOnNewDocument((when) => {
            const shift = new Date(when).getTime() - Date.now()
            const Real = Date
            class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift) } static now() { return Real.now() + shift } }
            window.Date = Fake
        }, iso)
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent('/portal')}${extra}`, { waitUntil: 'networkidle0' })
        await wait(1400)
        return page
    }
    // The ring and the timeline need an open day; the test business is closed on Sundays, so today is opened.
    let p = await at('2026-10-16T14:20:00+01:00', '&opentoday=1')
    const ring = await p.evaluate(() => ({
        label: document.querySelector('.biz-ring svg')?.getAttribute('aria-label') || '',
        arcs: document.querySelectorAll('.biz-ring__booked').length,
        pending: document.querySelectorAll('.biz-ring__booked.is-pending').length,
        pct: document.querySelector('.biz-ring__pct')?.textContent,
        money: document.querySelector('.biz-ring__money')?.textContent || '',
    }))
    check(/booked/.test(ring.label) && /earned/.test(ring.label), `the ring says how full the day is and the money: ${ring.label}`)
    check(ring.arcs === 2 && ring.pending === 1, `each booking is an arc, waiting ones marked: ${ring.arcs}/${ring.pending}`)
    check(/earned/.test(ring.money) && /to come/.test(ring.money), 'earned and still to come are shown apart')
    check(/Closes/.test(await text(p, '.biz-agenda')), 'the timeline ends with closing time')
    // today1: open with bookings, the cover says what is next once; no second "Next" card under the ring.
    const openDay = await p.evaluate(() => ({
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
        line: document.querySelector('.biz-dayhead__line')?.textContent || '',
        sign: document.querySelector('.biz-sign')?.textContent || '',
        nextCard: Boolean(document.querySelector('.biz-ov__next')),
        signHidden: document.querySelector('.biz-sign')?.getAttribute('aria-hidden') === 'true',
    }))
    check(openDay.status === 'Open until 19:00.' && /^Next at 15:00 with Rui\.$/.test(openDay.line), `open: ${openDay.status} / ${openDay.line}`)
    check(/Open/.test(openDay.sign) && /till 19:00/.test(openDay.sign) && openDay.signHidden, `the door sign reads Open, hidden from screen readers: ${openDay.sign}`)
    check(!openDay.nextCard, 'the next booking is said on the cover, not again under the ring')
    await p.close()

    // today1: open with nothing booked today. Said once, on the cover; the ring shows free hours, not 0%.
    p = await at('2026-10-16T14:20:00+01:00', '&opentoday=1&emptyday=1')
    const empty = await p.evaluate(() => ({
        line: document.querySelector('.biz-dayhead__line')?.textContent || '',
        centre: document.querySelector('.biz-ov__day .biz-ring__centre')?.textContent || '',
        page: document.querySelector('.biz-page')?.innerText || '',
    }))
    check(/still yours to fill/.test(empty.line), `an empty open day: ${empty.line}`)
    check(/\d+ h/.test(empty.centre) && /free today/.test(empty.centre) && !/0%/.test(empty.page), `the ring shows free hours, not 0%: ${empty.centre}`)
    check((empty.page.match(/nothing booked|no bookings/gi) || []).length <= 1, 'an empty day is said once at most')
    await p.close()

    // today1: fully booked. The cover says so and finds the next free time on a later day.
    p = await at('2026-10-16T14:20:00+01:00', '&opentoday=1&fullday=1')
    const full = await p.evaluate(() => ({
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
        line: document.querySelector('.biz-dayhead__line')?.textContent || '',
        sign: document.querySelector('.biz-sign__word')?.textContent || '',
    }))
    check(full.status === 'Fully booked today.' && /Every hour until 19:00 is taken\. Next free time is tomorrow at 09:00\./.test(full.line), `full: ${full.status} / ${full.line}`)
    check(full.sign === 'Full', `the sign reads Full: ${full.sign}`)
    await p.close()

    // today1: paused. The cover says it with the one action; the setup list no longer repeats it.
    p = await at('2026-10-16T14:20:00+01:00', '&opentoday=1&bizpaused=1')
    const paused = await p.evaluate(() => ({
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
        action: document.querySelector('.biz-band__actions a')?.getAttribute('href') || '',
        label: document.querySelector('.biz-band__actions a')?.textContent || '',
        sign: document.querySelector('.biz-sign__word')?.textContent || '',
        setup: document.querySelector('.biz-setup')?.textContent || '',
    }))
    check(paused.status === 'Bookings are paused.' && paused.label === 'Turn bookings back on' && /\/portal\/page$/.test(paused.action), `paused: ${paused.status} / ${paused.label} ${paused.action}`)
    check(paused.sign === 'Back soon' && !/paused/i.test(paused.setup), `paused once, on the cover: ${paused.sign} / ${paused.setup}`)
    await p.close()

    // The cover at the narrowest phones: the sign never sits on the words, and long names wrap.
    for (const flags of ['&opentoday=1&fullday=1', '&opentoday=1&bizpaused=1', '&nohours=1']) {
        for (const [w, h] of [[320, 640], [390, 844]]) {
            p = await at('2026-10-16T14:20:00+01:00', flags, w, h)
            const r = await p.evaluate(() => {
                const sign = document.querySelector('.biz-sign__card')?.getBoundingClientRect()
                const words = document.querySelector('.biz-band__words')?.getBoundingClientRect()
                return {
                    overflow: document.documentElement.scrollWidth > window.innerWidth,
                    clear: sign && words ? sign.bottom <= words.top : false,
                    cut: [...document.querySelectorAll('.biz-agenda__who, .biz-dayhead__status, .biz-dayhead__line')].some((el) => el.scrollWidth > el.clientWidth + 1),
                }
            })
            check(!r.overflow && r.clear && !r.cut, `cover fits at ${w}px with ${flags}: ${JSON.stringify(r)}`)
            await p.close()
        }
    }

    p = await open('/portal')
    check(/1 booking waits for you/.test(await text(p, '.biz-ov__needs')), 'what needs the owner sits beside the ring')
    check(await p.evaluate(() => document.querySelectorAll('.biz-weekrings__day').length === 7), 'this week as seven rings')
    check(/Closed/.test(await p.evaluate(() => [...document.querySelectorAll('.biz-weekrings__day')].pop()?.textContent || '')), 'a closed day says so')
    check(/3\.3/.test(await text(p, '.biz-ovcard--link')) && /2 waiting/.test(await text(p, '.biz-ovcard--link')), 'reviews card: average and replies waiting')
    check(/visits/.test(await text(p, '.biz-ov__side')) && /Copy link/.test(await text(p, '.biz-ov__side')), 'page card: visits and the share link')
    await p.evaluate(() => [...document.querySelectorAll('.biz-weekrings__day')][2]?.click())
    await wait(700)
    check(await p.evaluate(() => window.__path) === '/portal/calendar', 'a day ring opens that day in the calendar')
    check(p.errors.length === 0, `no page errors on the overview: ${p.errors.join(' | ')}`)
    await p.close()

    // The greeting uses the owner's first name and the sky follows the real sun over the shop.
    p = await open('/portal', 1272, 800, '&opentoday=1')
    const head = await p.evaluate(() => ({
        hello: document.querySelector('.biz-dayhead__hello')?.textContent || '',
        line: document.querySelector('.biz-dayhead__line')?.textContent || '',
        sky: [...(document.querySelector('.biz-main')?.classList || [])].join(' '),
    }))
    check(/^Good (morning|afternoon|evening), Miles/.test(head.hello), `greets the owner by first name: ${head.hello}`)
    check(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) \d+ (January|February|March|April|May|June|July|August|September|October|November|December)$/.test(head.hello), `the date sits beside the greeting: ${head.hello}`)
    check(/biz-main--(night|dawn|day|golden|dusk)/.test(head.sky) && /is-today/.test(head.sky), `the sky is set from the sun: ${head.sky}`)
    await p.close()

    // A business with no booking ever: no zeros, the open day on the ring and the way to a first booking.
    // At midday, so the wall clock never turns the first day into an evening.
    p = await at('2026-10-16T12:00:00+01:00', '&opentoday=1&fresh=1')
    const fresh = await p.evaluate(() => ({
        centre: document.querySelector('.biz-ring__centre')?.textContent || '',
        label: document.querySelector('.biz-ring svg')?.getAttribute('aria-label') || '',
        first: document.querySelector('.biz-first')?.textContent || '',
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
        week: Boolean(document.querySelector('.biz-ov__week')),
        reviews: Boolean(document.querySelector('.biz-ovcard--link')),
        shares: document.querySelectorAll('.biz-share').length,
        money: /€\s?0|0%/.test(document.querySelector('.biz-ov__grid')?.textContent || ''),
    }))
    check(/Open today/.test(fresh.centre) && /first booking lands here/.test(fresh.centre), `the ring shows the open day, not zeros: ${fresh.centre}`)
    check(/No bookings yet/.test(fresh.label) && !/earned/.test(fresh.label), `the ring's label says so too: ${fresh.label}`)
    check(fresh.status === 'Ready for your first booking.' && /Copy link/.test(fresh.first) && /QR poster/.test(fresh.first) && !/first booking/.test(fresh.first), `the cover says what to do, the card holds the link and the poster: ${fresh.status}`)
    check(!fresh.week && !fresh.reviews && fresh.shares === 1, 'no week of zeros, no empty reviews, the link once')
    check(!fresh.money, 'no zero money and no 0% anywhere on the first day')
    await p.evaluate(() => [...document.querySelectorAll('.biz-first button')].find((b) => /QR poster/.test(b.textContent))?.click())
    await wait(700)
    check(await p.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), 'the QR poster opens from Today')
    check(p.errors.length === 0, `no page errors on the first day: ${p.errors.join(' | ')}`)
    await p.close()

    for (const [w, h] of [[320, 640], [390, 844]]) {
        p = await open('/portal', w, h, '&opentoday=1&fresh=1')
        const r = await p.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            clipped: [...document.querySelectorAll('.biz-ovpanel, .biz-first, .biz-share')].some((el) => el.scrollWidth > el.clientWidth + 1),
        }))
        check(!r.overflow && !r.clipped, `the first day fits at ${w}px`)
        await p.close()
    }

    // After closing, at a set evening hour: the day goes on paper and tomorrow comes forward.
    p = await at('2026-10-16T20:30:00+01:00', '&tomorrow=1')
    const eve = await p.evaluate(() => ({
        slip: document.querySelector('.biz-slip')?.textContent || '',
        money: document.querySelector('.biz-slip__money')?.textContent || document.querySelector('.biz-slip__money number-flow-react')?.getAttribute('aria-label') || '',
        bigRing: Boolean(document.querySelector('.biz-ov__day .biz-ring:not(.is-small)')),
        aheadRing: document.querySelector('.biz-ahead .biz-ring__centre')?.textContent || '',
        tomorrow: document.querySelector('.biz-tomorrow')?.textContent || '',
        share: document.querySelector('.biz-tomorrow a[href*="wa.me"]')?.getAttribute('href') || '',
        sky: document.querySelector('.biz-main')?.className || '',
        line: document.querySelector('.biz-dayhead__line')?.textContent || '',
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
    }))
    check(/Today, in full/.test(eve.slip) && /earned from 1 visit/.test(eve.slip) && /Booked online/.test(eve.slip) && /No-shows/.test(eve.slip), `the evening slip: ${eve.slip}`)
    check(!eve.bigRing, 'after closing the big ring gives way to the slip')
    check(/^2booked/.test(eve.aheadRing.replace(/\s/g, '')), `tomorrow's ring says what is booked: ${eve.aheadRing}`)
    check(/^Tomorrow/.test(eve.tomorrow) && /open 09:00 to 19:00/.test(eve.tomorrow) && /First at 09:00 with Ana Ferreira, Haircut\./.test(eve.tomorrow) && /9 hours free/.test(eve.tomorrow) && /09:50 to 19:00/.test(eve.tomorrow) && /View in calendar/.test(eve.tomorrow), `tomorrow: ${eve.tomorrow}`)
    check(/Free%20tomorrow/.test(eve.share) && /src%3Dwa/.test(eve.share), 'tomorrow\'s free times go out on WhatsApp with the link')
    check(/biz-main--(dusk|night)/.test(eve.sky) && /Closed for the day/.test(eve.status) && /^1 visit done, none missed\.$/.test(eve.line), `evening sky, status and line: ${eve.sky} / ${eve.status} / ${eve.line}`)
    check(p.errors.length === 0, `no page errors in the evening: ${p.errors.join(' | ')}`)
    await p.close()

    p = await at('2026-10-16T08:10:00+01:00', '')
    const morning = await p.evaluate(() => ({ hello: document.querySelector('.biz-dayhead__hello')?.textContent || '', status: document.querySelector('.biz-dayhead__status')?.textContent || '', line: document.querySelector('.biz-dayhead__line')?.textContent || '', sky: document.querySelector('.biz-main')?.className || '', sign: document.querySelector('.biz-sign')?.textContent || '' }))
    check(/^Good morning/.test(morning.hello) && /You open at 09:00/.test(morning.status) && /^2 bookings today\. The first is Jameson at 10:00, Haircut\.$/.test(morning.line), `morning: ${morning.hello} / ${morning.status} / ${morning.line}`)
    check(/Opens/.test(morning.sign) && /09:00/.test(morning.sign), `before opening the sign reads Opens 09:00: ${morning.sign}`)
    check(/biz-main--dawn/.test(morning.sky), `first light is dawn: ${morning.sky}`)
    await p.close()

    p = await at('2026-10-18T12:00:00+01:00', '&tomorrow=1')
    check(/Closed today/.test(await text(p, '.biz-dayhead__status')) && /Tomorrow/.test(await text(p, '.biz-tomorrow')), 'a closed day says so and shows tomorrow')
    await p.close()

    // Sunday evening, closed all day (today1): closed is said once, the ring shows tomorrow, the week
    // ahead replaces the week that ended, the link stays on one line and the band carries the light.
    p = await at('2026-10-18T19:40:00+01:00', '&tomorrow=1')
    const sun = await p.evaluate(() => {
        const words = (sel) => document.querySelector(sel)?.textContent || ''
        const link = document.querySelector('.biz-ov__side .biz-share__link')
        const lh = link ? parseFloat(getComputedStyle(link).fontSize) * 2 : 0
        return {
            closedCount: (document.querySelector('.biz-page')?.innerText.match(/\bClosed\b/g) || []).length - (document.querySelector('.biz-sign')?.innerText.match(/\bClosed\b/g) || []).length,
            sign: document.querySelector('.biz-sign')?.textContent || '',
            closedRings: [...document.querySelectorAll('.biz-weekrings__day.is-closed')].length,
            status: words('.biz-dayhead__status'),
            line: words('.biz-dayhead__line'),
            ring: words('.biz-ahead .biz-ring__centre'),
            ringLabel: document.querySelector('.biz-ahead .biz-ring svg')?.getAttribute('aria-label') || '',
            title: words('.biz-ahead .biz-tomorrow__head'),
            week: words('.biz-ov__weekhead'),
            done: words('.biz-ov__weekdone'),
            firstDay: document.querySelector('.biz-weekrings__day')?.getAttribute('aria-label') || '',
            fill: words('.biz-tomorrow__fill'),
            linkOneLine: link ? link.getBoundingClientRect().height < lh + 24 && link.scrollHeight <= link.clientHeight + 1 : false,
            band: Boolean(document.querySelector('.biz-dayhead .biz-band__world .lc-pattern--calcada')),
            veil: document.querySelector('.biz-dayhead')?.className || '',
        }
    })
    check(sun.status === 'Closed today.' && sun.line === 'Enjoy the day off.', `the band says closed once and leaves the next day to its panel: ${sun.status} / ${sun.line}`)
    check(/Closed/.test(sun.sign) && /back tomorrow/.test(sun.sign), `the door sign is turned to Closed: ${sun.sign}`)
    check(sun.closedCount - sun.closedRings === 1, `"Closed" is said once outside the week rings (${sun.closedCount} in all, ${sun.closedRings} rings)`)
    check(!/Tomorrow/.test(sun.ring) && /2/.test(sun.ring) && /booked/.test(sun.ring) && /Tomorrow: 2 booked/.test(sun.ringLabel) && /^Tomorrow/.test(sun.title) && /Monday 19 October/.test(sun.title), `the ring shows tomorrow under one title: ${sun.title} / ${sun.ring}`)
    check(/The week ahead/.test(sun.week) && /19 to 25 Oct/.test(sun.week) && /2 booked/.test(sun.week) && /Mon/.test(sun.firstDay) && /19/.test(sun.firstDay), `on Sunday the week ahead shows: ${sun.week} / ${sun.firstDay}`)
    check(/This week, in full/.test(sun.done) && /earned/.test(sun.done), `the week that ended is closed off in a line: ${sun.done}`)
    check(/^\d+ hours free$/.test(sun.fill) && !/%/.test(sun.fill), `tomorrow says its free time, not a percent: ${sun.fill}`)
    check(sun.linkOneLine, 'the booking link stays on one line')
    check(sun.band && /is-(dusk|night)/.test(sun.veil) && /is-paper/.test(sun.veil), `the band wears the business's world under the evening light: ${sun.veil}`)
    check(p.errors.length === 0, `no page errors on Sunday evening: ${p.errors.join(' | ')}`)
    await p.close()

    // ownerfix1: closed at 1280 x 551 (a 13 inch laptop at 150%). The next day leads full width with its
    // share button in the first screen, the week is one strip, and a quiet day drops the empty schedule.
    for (const [w, h] of [[1280, 551], [1366, 630], [1536, 660], [1470, 830]]) {
        p = await at('2026-10-18T19:40:00+01:00', '&tomorrow=1&emptyday=1', w, h)
        const r = await p.evaluate(() => {
            const box = (sel) => document.querySelector(sel)?.getBoundingClientRect()
            const grid = box('.biz-ov__grid'), ahead = box('.biz-ahead'), week = box('.biz-ov__week')
            const share = box('.biz-ahead a[href*="wa.me"]')
            const rings = [...document.querySelectorAll('.biz-ov__week .biz-weekrings__day')].map((d) => Math.round(d.getBoundingClientRect().top))
            const words = document.querySelector('.biz-page')?.innerText || ''
            return {
                overflow: document.documentElement.scrollWidth > window.innerWidth,
                aheadFull: ahead && grid ? Math.abs(ahead.width - grid.width) <= 2 : false,
                weekFull: week && grid ? Math.abs(week.width - grid.width) <= 2 : false,
                strip: new Set(rings).size === 1 && rings.length === 7,
                weekTall: week ? Math.round(week.height) : 0,
                shareSeen: share ? share.bottom <= window.innerHeight : false,
                timeline: Boolean(document.querySelector('.biz-ov__timeline')),
                sideRow: getComputedStyle(document.querySelector('.biz-ov__side')).flexDirection,
                oldButton: /Open tomorrow/.test(words),
                tomorrows: (words.match(/\btomorrow\b/gi) || []).length - (document.querySelector('.biz-sign')?.innerText.match(/\btomorrow\b/gi) || []).length,
                clipped: [...document.querySelectorAll('.biz-ahead .ui-btn, .biz-tomorrow__chips li')].some((el) => el.scrollWidth > el.clientWidth + 1),
            }
        })
        check(!r.overflow && !r.clipped && r.aheadFull && r.weekFull && r.strip && r.weekTall < 200, `closed at ${w}x${h}: the next day and the week run full width, the week is one strip (${r.weekTall}px)`)
        check(r.shareSeen, `closed at ${w}x${h}: Send free times is in the first screen`)
        check(!r.timeline && r.sideRow === 'row', `closed with nothing today at ${w}x${h}: no empty schedule, reviews beside the page card`)
        check(!r.oldButton && r.tomorrows === 1, `"tomorrow" is said once, as the panel's title (${r.tomorrows})`)
        await p.close()
    }

    // ownerfix2: hovering Send free times keeps its words readable (a link inside a button).
    p = await at('2026-10-18T19:40:00+01:00', '&tomorrow=1', 1440, 900)
    await p.hover('.biz-ahead a.ui-btn--primary'); await wait(300)
    const hov = await p.evaluate(() => { const b = document.querySelector('.biz-ahead a.ui-btn--primary'); const cs = getComputedStyle(b); return { color: cs.color, bg: cs.backgroundColor, text: getComputedStyle(b.querySelector('span')).color } })
    check(hov.text !== hov.bg && hov.color === 'rgb(255, 255, 255)', `Send free times keeps white words on hover: ${JSON.stringify(hov)}`)
    await p.close()

    // Balanced at desktop width: the day beside the week, the same width (an open day).
    p = await at('2026-10-16T12:00:00+01:00', '&tomorrow=1', 1440, 900)
    const cols = await p.evaluate(() => {
        const w = (sel) => Math.round(document.querySelector(sel)?.getBoundingClientRect().width || 0)
        return { day: w('.biz-ov__day'), week: w('.biz-ov__week'), timeline: w('.biz-ov__timeline'), side: w('.biz-ov__side') }
    })
    check(Math.abs(cols.day - cols.week) <= 2 && Math.abs(cols.timeline - cols.side) <= 2, `two equal columns: ${JSON.stringify(cols)}`)
    await p.close()

    // Phones, including the app's three share buttons: nothing runs out of its card.
    for (const [w, h] of [[320, 640], [360, 760], [390, 844]]) {
        p = await at('2026-10-18T19:40:00+01:00', '&tomorrow=1&native=1', w, h)
        const r = await p.evaluate(() => {
            const out = (el) => { const box = el.closest('.biz-ovpanel, .biz-ovcard, .biz-tomorrow')?.getBoundingClientRect(); const b = el.getBoundingClientRect(); return box ? b.right > box.right + 1 || b.left < box.left - 1 : false }
            return {
                overflow: document.documentElement.scrollWidth > window.innerWidth,
                spill: [...document.querySelectorAll('.biz-tomorrow__actions .ui-btn, .biz-share__actions .ui-btn, .biz-share__link')].filter(out).map((e) => e.textContent.trim()),
            }
        })
        check(!r.overflow && r.spill.length === 0, `Sunday evening fits at ${w}px: ${r.spill.join(', ')}`)
        await p.close()
    }

    for (const [w, h] of [[320, 640], [390, 844]]) {
        p = await at('2026-10-16T20:30:00+01:00', '&tomorrow=1', w, h)
        const r = await p.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            clipped: [...document.querySelectorAll('.biz-slip, .biz-tomorrow')].some((el) => el.scrollWidth > el.clientWidth + 1),
        }))
        check(!r.overflow && !r.clipped, `the evening fits at ${w}px`)
        await p.close()
    }

    // No hours at all: the cover asks for them, and there is no ring, week or timeline to draw yet.
    p = await open('/portal', 1272, 800, '&nohours=1')
    const none = await p.evaluate(() => ({
        status: document.querySelector('.biz-dayhead__status')?.textContent || '',
        action: document.querySelector('.biz-band__actions a')?.getAttribute('href') || '',
        sign: document.querySelector('.biz-sign__word')?.textContent || '',
        drawn: document.querySelectorAll('.biz-ring, .biz-weekrings, .biz-agenda').length,
    }))
    check(none.status === 'Your sign is up. It needs hours.' && /\/portal\/hours$/.test(none.action) && none.sign === 'Hours?', `no hours: ${none.status} / ${none.action} / ${none.sign}`)
    check(none.drawn === 0, `no ring, week or timeline before there are hours: ${none.drawn}`)
    await p.close()

    // Calendar: the date is the title, one line says what the day holds, free time can be booked from the rail.
    p = await at('2026-10-16T14:20:00+01:00', '', 1272, 800)
    await p.goto(`${url}/?path=${encodeURIComponent('/portal/calendar')}`, { waitUntil: 'networkidle0' })
    await wait(1000)
    const cal = await p.evaluate(() => ({
        // craft3: the page's name is read out before the date, not shown.
        title: [...(document.querySelector('.biz-calhead__title')?.childNodes || [])].filter((n) => !n.classList?.contains('sr-only')).map((n) => n.textContent).join(''),
        sum: document.querySelector('.biz-calhead__sum')?.textContent || '',
        picker: document.querySelector('.biz-datenav__input')?.type || '',
        shown: document.querySelector('.biz-datenav__input')?.getBoundingClientRect().width || 0,
        free: [...document.querySelectorAll('.biz-rail__free')].map((b) => b.getAttribute('aria-label')),
    }))
    check(cal.title === 'Friday 16 October', `the date is the title: ${cal.title}`)
    // nav1: the day says when it is in words first (Today, Tomorrow, Yesterday).
    check(/^(Today|Tomorrow|Yesterday)?\.? ?Open 09:00 to 19:00\. 2 bookings, 1 to confirm/.test(cal.sum), `the day in one line: ${cal.sum}`)
    check(cal.picker === 'date' && cal.shown <= 1, 'the date picker sits behind its icon, no US-format field')
    check(cal.free.some((l) => /Free 15:20 to 19:00/.test(l)) && !cal.free.some((l) => /09:00/.test(l)), `free time from now on, bookable: ${cal.free.join(' | ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.biz-rail__free')].pop()?.click())
    await wait(700)
    check(await p.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), 'tapping free time opens a new booking')
    await p.close()

    p = await open('/portal/calendar')
    await p.evaluate(() => [...document.querySelectorAll('.biz-seg__btn')].find((b) => b.textContent === 'Week')?.click())
    await wait(600)
    check(await p.evaluate(() => document.querySelectorAll('.biz-wb__day').length === 7), 'the calendar week is seven days, each headed by its ring')
    check(/Closed/.test(await p.evaluate(() => [...document.querySelectorAll('.biz-wb__day')].pop()?.textContent || '')), 'a closed day in the week says so')
    check(!/\b0%/.test(await text(p, '.biz-wb')), 'empty days say Open or No visits, never 0%')
    await p.close()

    p = await open('/portal', 1272, 800)
    check(!(await p.evaluate(() => [...document.querySelectorAll('.biz-navlink')].some((a) => a.textContent.includes('Loca AI')))), 'Loca AI is out of the navigation until it exists')
    await p.close()

    for (const [w, h] of [[320, 640], [390, 844], [1024, 768], [1272, 588]]) {
        p = await open('/portal', w, h)
        const r = await p.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            ring: document.querySelector('.biz-ring')?.getBoundingClientRect().right <= window.innerWidth,
            clipped: [...document.querySelectorAll('.biz-ovpanel, .biz-ovcard')].some((el) => el.scrollWidth > el.clientWidth + 1),
            // nav1: the tablet rail's places are in the bar too, hidden on a phone; count what shows.
            tabs: [...document.querySelectorAll('.biz-tab')].filter((t) => t.getClientRects().length).map((t) => t.textContent.trim() || t.getAttribute('aria-label')).join('|'),
        }))
        check(!r.overflow && r.ring && !r.clipped, `overview fits at ${w}px`)
        // craft1: New booking sits in the middle of the bar.
        if (w < 1024) check(r.tabs === 'Today|Calendar|New booking|Clients|More', `phone tabs: ${r.tabs}`)
        await p.close()
    }
}
