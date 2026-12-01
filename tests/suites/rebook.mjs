// One-tap rebooking: client Home, past bookings, the bell item and the manage link from an email.

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 390, vh = 844, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(500)
        return page
    }
    const rpc = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent?.trim() || '', sel)
    const clickText = (p, sel, label) => p.evaluate((s, l) => {
        const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim() === l)
        el?.click()
        return Boolean(el)
    }, sel, label)

    let p = await open('/client')
    const cards = await p.evaluate(() => [...document.querySelectorAll('.lc-again')].map((el) => ({
        name: el.querySelector('.lc-again__id strong')?.textContent,
        due: el.querySelector('.lc-again__when')?.textContent || '',
        ring: el.querySelector('.lc-again__ring')?.getAttribute('aria-label') || '',
        ringText: el.querySelector('.lc-again__ring')?.textContent || '',
        ringDue: Boolean(el.querySelector('.lc-again__ring.is-due')),
        what: el.querySelector('.lc-again__what')?.textContent,
        action: el.querySelector('.lc-again__foot .ui-btn:last-child')?.textContent?.trim(),
    })))
    check(cards.length === 2, `two places to book again: ${cards.length}`)
    check(cards[0]?.name === 'Femtos Barbearia' && /^Due /.test(cards[0]?.due), `soonest due first, with when: ${JSON.stringify(cards[0])}`)
    check(cards[0]?.what === 'Haircut with Rita', `same service and person as last time: ${cards[0]?.what}`)
    // again2: the ring says how many days are left; the line beside it says when and how often.
    check(/^Due in 10 days, on \d+ \w+$/.test(cards[0]?.ring) && cards[0]?.ringText === '10days' && !cards[0]?.ringDue && /^Due \d+ \w+\. Every 4 weeks\.$/.test(cards[0]?.due), `the ring counts down to the due day, with how often beside it: ${JSON.stringify(cards[0])}`)
    check(!cards[1]?.ring && cards[1]?.action === 'See services', `a place whose service is gone sends you to its page: ${JSON.stringify(cards[1])}`)
    check(p.errors.length === 0, `no page errors on Home: ${p.errors.join(' | ')}`)

    await clickText(p, '.lc-again .ui-btn', 'Book again')
    await wait(900)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-bk-again'))), 'Book again opens the time picker straight away')
    check(/with Rita/.test(await text(p, '.lc-bk-again__line')), 'the sheet says it is the same as last time')
    check(/every 4 weeks/.test(await text(p, '.lc-bk-again__rhythm')), `the sheet explains the suggested day: ${await text(p, '.lc-bk-again__rhythm')}`)
    check(await p.evaluate(() => {
        const usual = document.querySelector('.lc-bk-day.is-usual')
        return Boolean(usual) && usual.getAttribute('aria-pressed') === 'true' && usual.querySelector('.lc-bk-day__sub')?.textContent === 'Usual'
    }), 'the usual day is picked and marked')
    let slotCalls = await rpc(p, 'get_available_slots')
    check(slotCalls.length > 0 && slotCalls.every((a) => a.p_staff_id === 'm2' && a.p_service_id === 's1'), `free times are Rita's: ${JSON.stringify(slotCalls.at(-1))}`)
    check(await text(p, '.lc-bk-slot') === '14:00', `first free time is Rita's: ${await text(p, '.lc-bk-slot')}`)
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-bk-slot')].every((b) => /:(00|30)$/.test(b.textContent))), 'times stay on the half hour')
    await clickText(p, '.ui-seg__btn', 'Anyone free')
    await wait(600)
    slotCalls = await rpc(p, 'get_available_slots')
    check(slotCalls.at(-1)?.p_staff_id === null && await text(p, '.lc-bk-slot') === '09:00', 'Anyone free widens the times')
    const sheetFits = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    check(sheetFits, 'rebook sheet fits a phone')
    check(p.errors.length === 0, `no page errors in the sheet: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/client', 390, 844, '&noplaces=1')
    check(await p.evaluate(() => !document.querySelector('.lc-again')), 'no Book again section before a first visit')
    await p.close()

    p = await open('/client/appointments')
    await clickText(p, '.ui-seg__btn', 'Past 4')
    await wait(300)
    const rows = await p.evaluate(() => [...document.querySelectorAll('.lc-cl-past')].map((el) => ({
        id: el.id,
        action: el.querySelector('.lc-cl-past__again')?.textContent?.trim() || '',
        tag: el.querySelector('.lc-cl-past__again')?.tagName,
    })))
    check(rows.length === 4, `four past bookings: ${rows.length}`)
    check(rows.filter((r) => r.action === 'Book again' && r.tag === 'BUTTON').length === 3, `past rows book again in place: ${JSON.stringify(rows)}`)
    check(rows.some((r) => r.action === 'See services' && r.tag === 'A'), 'a service that is gone links to the page instead')
    await p.evaluate(() => document.querySelector('#booking-c2 .lc-cl-past__again')?.click())
    await wait(800)
    check(await text(p, '.lc-bk-service__name') === 'Beard trim', 'a past row books its own service')
    check(!/with/.test(await text(p, '.lc-bk-again__line')), 'and does not force last visit\'s person onto a different service')
    check((await rpc(p, 'get_available_slots')).at(-1)?.p_staff_id === null, 'so any free person is shown')
    check(p.errors.length === 0, `no page errors on bookings: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/client/appointments?again=c3')
    await wait(600)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-bk-again'))), 'the bell item opens Book again for that visit')
    await p.close()

    p = await open('/client/notifications')
    const item = await p.evaluate(() => {
        const el = [...document.querySelectorAll('.lc-ibx__item')].find((e) => e.querySelector('.lc-ibx__label')?.textContent === 'How was it?')
        return el && { href: el.getAttribute('href'), title: el.querySelector('.lc-ibx__title')?.textContent }
    })
    check(item?.href === '/client/appointments?rate=c3' && item?.title === 'Haircut', `follow-up bell item asks for stars first: ${JSON.stringify(item)}`)
    await p.close()

    p = await open('/b/tok-1234567890abcdef1234567890abcdef', 390, 844, '&guest=1')
    check(/Book your next visit/.test(await text(p, '.lc-again-mb')), 'manage link for a past visit offers Book again')
    check(/every 4 weeks/.test(await text(p, '.lc-again-mb')), 'with the rhythm')
    await clickText(p, '.lc-again-mb .ui-btn', 'Book again')
    await wait(900)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-bk-again'))), 'manage link opens the sheet')
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await clickText(p, '.ui-btn', 'Continue')
    await wait(400)
    const prefilled = await p.evaluate(() => [...document.querySelectorAll('.lc-bk-details input')].map((i) => i.value))
    check(prefilled.includes('Ana Guest') && prefilled.includes('ana@guest.pt'), `guest details are filled in: ${JSON.stringify(prefilled)}`)
    await clickText(p, '.ui-btn', 'Confirm booking')
    await wait(700)
    const booked = (await rpc(p, 'book_appointment')).at(-1)
    check(booked?.p_staff_id === 'm2' && booked?.p_service_id === 's1' && booked?.p_client_email === 'ana@guest.pt' && /911111111/.test(booked?.p_client_phone || ''), `books the same service with the same person: ${JSON.stringify(booked)}`)
    check(p.errors.length === 0, `no page errors on the manage page: ${p.errors.join(' | ')}`)

    // page1 (doc 38): the manage page on a phone. Confirmed once (the stamp), the stamp under the business on
    // a narrow ticket, Cancel in the danger colour on its own line, the report card laid out like its
    // neighbours, the date tile's month at 12px.
    await p.close()
    p = await open('/b/tok-1234567890abcdef1234567890abcdef', 320, 700, '&guest=1&guestchat=1')
    await wait(500)
    let mb = await p.evaluate(() => {
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect()
        const cancel = [...document.querySelectorAll('.lc-cl-bk__actions .ui-btn')].find((b) => /Cancel booking/.test(b.textContent))
        const others = [...document.querySelectorAll('.lc-cl-bk__actions .ui-btn')].filter((b) => b !== cancel)
        const report = document.querySelector('.lc-sup-link__head .ui-btn')?.getBoundingClientRect()
        const words = document.querySelector('.lc-sup-link__head > div')?.getBoundingClientRect()
        return {
            when: document.querySelector('.lc-cl-bk__when')?.textContent,
            stampBelow: (r('.lc-bk-ticket__stamp')?.top || 0) >= (r('.lc-bk-ticket__addr')?.bottom || 1) - 2,
            bizWide: Math.round(r('.lc-bk-ticket__biz')?.width || 0),
            cancelRow: cancel && others.every((o) => o.getBoundingClientRect().bottom <= cancel.getBoundingClientRect().top + 1),
            cancelColour: cancel ? getComputedStyle(cancel).color : '',
            danger: getComputedStyle(document.documentElement).getPropertyValue('--lc-danger').trim(),
            reportUnder: report && words ? Math.abs(report.left - words.left) < 2 && report.top >= words.bottom - 1 : false,
        }
    })
    check(mb.when === 'Tomorrow', `a confirmed booking says Confirmed once, on the stamp: ${mb.when}`)
    check(mb.stampBelow && mb.bizWide >= 160, `on a narrow ticket the stamp sits under the business, which keeps its width (${mb.bizWide}px)`)
    check(mb.cancelRow, 'Cancel booking has its own line under the other actions')
    check(mb.cancelColour && mb.cancelColour !== 'rgba(0, 0, 0, 0)' && await p.evaluate((c) => { const i = document.createElement('i'); i.style.color = c; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v }, mb.danger) === mb.cancelColour, `Cancel booking is in the danger colour at rest: ${mb.cancelColour}`)
    check(mb.reportUnder, 'Report a problem sits under its words, like Book again and Create account')
    await p.close()
    p = await open('/b/tok-1234567890abcdef1234567890abcdef', 320, 700, '&guest=1')
    await wait(500)
    mb = await p.evaluate(() => ({
        month: parseFloat(getComputedStyle(document.querySelector('.lc-cl-past__date small') || document.body).fontSize),
        due: [...document.querySelectorAll('.lc-mb__text p')].map((x) => x.textContent).find((t) => /Next due/.test(t)) || '',
    }))
    check(mb.month >= 12, `the date tile's month is 12px or more: ${mb.month}px`)
    check(!mb.due || /Next due \d+ [A-Z][a-z]{2}\./.test(mb.due), `the due date stays on one line: ${mb.due}`)

    // waweb1: no WhatsApp offer until the website messages are approved; then a switch, off until the
    // client turns it on, and their yes sent with the booking just made.
    check((await rpc(p, 'booking_wa_opt_in')).length === 0, 'no WhatsApp opt-in while it is not offered')
    await p.close()
    p = await open('/b/tok-1234567890abcdef1234567890abcdef?again=1', 390, 844, '&guest=1&waweb=1')
    await wait(400)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await clickText(p, '.ui-btn', 'Continue')
    await wait(400)
    const offer = await p.evaluate(() => {
        const row = [...document.querySelectorAll('.lc-bk-details .ui-switchrow')].find((r) => /on WhatsApp/.test(r.textContent))
        return row && { on: row.querySelector('[role="switch"]').getAttribute('aria-checked'), text: row.textContent }
    })
    check(offer?.on === 'false' && /Reply STOP/.test(offer.text), `the booking sheet offers WhatsApp, off until they say yes: ${JSON.stringify(offer)}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-bk-details .ui-switchrow [role="switch"]')].at(-1).click())
    await clickText(p, '.ui-btn', 'Confirm booking')
    await wait(800)
    const yes = await rpc(p, 'booking_wa_opt_in')
    check(yes.length === 1 && yes[0].p_appointment, `their yes goes with the booking: ${JSON.stringify(yes)}`)
    check(/WhatsApp news goes to/.test(await text(p, '.lc-bk-done')), 'and the done screen says where the news goes')
    await p.close()

    p = await open('/b/tok-1234567890abcdef1234567890abcdef?again=1', 390, 844, '&guest=1')
    await wait(500)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-bk-again'))), 'the email button opens Book again directly')
    await p.close()

    p = await open('/b/tok-1234567890abcdef1234567890abcdef?stop=1', 390, 844, '&guest=1')
    check(await text(p, '.lc-again-stop__title') === 'Stop follow-up emails?', 'stop link asks first')
    await clickText(p, '.lc-again-stop .ui-btn', 'Stop them')
    await wait(500)
    check((await rpc(p, 'stop_emails_by_link')).length === 1 && /^Done\./.test(await text(p, '.lc-again-stop')), 'one tap stops them and says so')
    await p.close()

    for (const [w, h] of [[320, 640], [390, 844], [1024, 768], [1272, 588]]) {
        p = await open('/client', w, h)
        const r = await p.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            clipped: [...document.querySelectorAll('.lc-again')].some((el) => el.scrollWidth > el.clientWidth + 1),
            touch: [...document.querySelectorAll('.lc-again .ui-btn')].every((el) => el.getBoundingClientRect().height >= 36),
        }))
        check(!r.overflow && !r.clipped, `Book again cards fit at ${w}px`)
        check(r.touch, `Book again buttons are tappable at ${w}px`)
        await p.close()
    }
}
