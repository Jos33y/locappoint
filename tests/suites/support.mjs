// Support: the inbox for businesses and clients, Help pointing to it, a paused business, and the
// admin queue with its actions. The database rules are tested in supabase/queries/support-desk-verify.sql.

export default async ({ browser, url, check }) => {
    const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 1272, vh = 900, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(600)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel)
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const click = (p, sel, label) => p.evaluate((s, l) => { const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim().startsWith(l)); el?.click(); return Boolean(el) }, sel, label)
    const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

    // Support has its own row in the sidebar, under a line, with replies not yet read
    let p = await open('/portal')
    // nav1: Help is in the sidebar on its own and carries Support's replies.
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-sidebar .biz-navgroup--support a[href="/portal/help"]'))), 'Help is in the sidebar on its own')
    await p.close()

    // Bookings: every booking as a list, tap one to open the same sheet as the calendar
    p = await open('/portal/bookings')
    check(/Jameson/.test(await text(p, '.biz-bkl__days')) && /Rui/.test(await text(p, '.biz-bkl__days')), 'upcoming bookings are listed')
    check(/Today/.test(await text(p, '.biz-bkl__date')), 'grouped under the day')
    await click(p, '.ui-seg button', 'To confirm'); await wait(500)
    check(!/Jameson/.test(await text(p, '.biz-bkl__days')) && /Rui/.test(await text(p, '.biz-bkl__days')), 'To confirm shows only the ones waiting')
    await click(p, '.biz-bkl-row', '15:00'); await wait(500)
    check(/Rui/.test(await text(p, '.ui-sheet')), 'a row opens the booking sheet')
    check(p.errors.length === 0, `bookings errors ${p.errors}`)
    await p.close()
    p = await open('/portal/bookings', 390, 844)
    check(await fits(p), 'bookings fit a phone')
    await p.close()

    // Business: its own Support page, separate from Help
    p = await open('/portal/support')
    check((await rpcs(p, 'my_tickets')).some((a) => a.p_side === 'business' && a.p_business), 'the business inbox asks for the business tickets')
    check(/Clients cannot see Saturday/.test(await text(p, '.lc-sup__rows')) && /Resolved/.test(await text(p, '.lc-sup__rows')), 'tickets list with their status')
    check(/We are (online|away)/.test(await text(p, '.lc-sup-desk__title')) && (await p.evaluate(() => document.querySelectorAll('.lc-sup-start').length)) === 3, 'the desk says if we are in, with three ways to start')
    check(await click(p, '.lc-sup-row', 'Clients cannot see Saturday'), 'a ticket opens')
    await wait()
    check(/LocAppoint support/.test(await text(p, '.lc-sup-msgs')), 'our reply shows as LocAppoint support')
    await p.type('.lc-sup-reply textarea', 'Thanks, all good now')
    await click(p, '.lc-sup-reply .ui-btn', 'Send'); await wait()
    check((await rpcs(p, 'reply_ticket')).some((a) => a.p_id === 'st2' && a.p_body === 'Thanks, all good now'), 'a reply goes to that ticket')
    await click(p, '.lc-sup-start', 'Something else'); await wait()
    await click(p, '.ui-sheet .ui-chip', 'My business page')
    await p.type('.ui-sheet input', 'Photos do not upload')
    await p.type('.ui-sheet textarea', 'The cover photo fails every time I try.')
    await click(p, '.ui-sheet .ui-btn', 'Send'); await wait()
    check((await rpcs(p, 'open_ticket')).some((a) => a.p_side === 'business' && a.p_category === 'business_page' && a.p_subject === 'Photos do not upload' && a.p_appointment === null), 'a new ticket from the business')
    check(p.errors.length === 0, `support page errors ${p.errors}`)
    await p.close()

    // ownerfix1: on a 13 inch laptop at 150% (1280 x 551) the desk is one slim line and short choices,
    // and the first ticket is in view without scrolling. Away wears a moon, not a grey dot.
    for (const [w, h] of [[1280, 551], [1366, 630], [1536, 660], [1470, 830]]) {
        p = await open('/portal/support', w, h)
        const r = await p.evaluate(() => {
            const desk = document.querySelector('.lc-sup-desk').getBoundingClientRect()
            const row = document.querySelector('.lc-sup-row')?.getBoundingClientRect()
            const titles = [...document.querySelectorAll('.lc-sup-start b')].map((b) => b.textContent)
            const tiles = [...document.querySelectorAll('.lc-sup-start')].map((t) => Math.round(t.getBoundingClientRect().top))
            return {
                overflow: document.documentElement.scrollWidth > window.innerWidth,
                deskTall: Math.round(desk.height),
                rowSeen: row ? row.bottom <= window.innerHeight : false,
                titles: titles.join('|'),
                oneRow: new Set(tiles).size === 1,
                wrapped: [...document.querySelectorAll('.lc-sup-start b')].some((b) => b.getClientRects().length > 1 || b.getBoundingClientRect().height > 26),
                radio: Boolean(document.querySelector('.lc-sup-desk:not(.is-open) .lc-sup-desk__dot')),
            }
        })
        check(!r.overflow && r.deskTall <= 150 && r.oneRow && !r.wrapped, `support desk at ${w}x${h}: slim, three choices on one row (${r.deskTall}px)`)
        check(r.titles === 'A booking|Money|Something else', `short titles: ${r.titles}`)
        check(r.rowSeen, `the first ticket is in view at ${w}x${h}`)
        check(!r.radio, 'away has no grey dot that reads as a radio button')
        await p.close()
    }
    p = await open('/portal/support', 390, 844)
    const ph = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth > window.innerWidth, list: new Set([...document.querySelectorAll('.lc-sup-start')].map((t) => Math.round(t.getBoundingClientRect().left))).size === 1 }))
    check(!ph.overflow && ph.list, 'on a phone the three choices are a list')
    await p.close()

    p = await open('/portal/support', 1272, 900, '&paused=1')
    check(/paused by LocAppoint/.test(await text(p, '.lc-sup-paused')) && /Two reports/.test(await text(p, '.lc-sup-paused')), 'a paused business sees why')
    await p.close()

    p = await open('/portal/support', 390, 844, '&notickets=1')
    check(/No tickets yet/.test(await text(p, '.lc-sup-empty')), 'empty inbox explains itself')
    check(await p.evaluate(() => !document.querySelector('.lc-sup__pane')), 'no empty conversation pane when there are no tickets')
    check(await fits(p), 'support fits a phone')
    await p.close()

    p = await open('/portal/help')
    check(/1 reply from us|open ticket|Write to us/.test(await text(p, '.lc-help__inbox')), `Help shows the Support inbox: ${await text(p, '.lc-help__inbox')}`)
    await p.close()

    // Client: the same inbox, client side, opening on ?t=
    p = await open('/client/support?t=st1', 390, 844)
    check((await rpcs(p, 'my_ticket')).some((a) => a.p_id === 'st1'), 'a link with ?t opens that ticket')
    check(/Waiting on you/.test(await text(p, '.lc-sup-thread__state')) && /Haircut, Femtos Barbearia/.test(await text(p, '.lc-sup-thread__booking')), 'the ticket shows its status and booking')
    await click(p, '.lc-sup-reply .ui-btn', 'This is sorted'); await wait()
    check((await rpcs(p, 'close_ticket')).some((a) => a.p_id === 'st1'), 'the client can close it')
    check(await fits(p), 'client ticket fits a phone')
    check(p.errors.length === 0, `client support errors ${p.errors}`)
    await p.close()

    // admin2: Support as an inbox. Queue, ticket, details; the chat read only by a deliberate, logged tap.
    const desk = async (vw = 1440, vh = 900, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent('/admin-shell/support')}&guest=1${extra}`, { waitUntil: 'networkidle0' })
        await wait(1200)
        return page
    }
    p = await desk()
    const q = await p.evaluate(() => [...document.querySelectorAll('.ad-item')].map((b) => ({ text: b.textContent, on: b.classList.contains('is-on'), turn: Boolean(b.querySelector('.ad-item__turn')) })))
    check(q.length === 2 && /#1042/.test(q[0].text) && /Money or safety/.test(q[0].text) && q[0].turn, `money and safety first, marked as waiting on us: ${q[0]?.text.slice(0, 80)}`)
    check(q[0].on && !/ticket=/.test(await p.evaluate(() => location.search)), 'on a wide screen the first ticket opens by itself, without touching the address')
    check(/Stripe shows one capture/.test(await text(p, '.ad-thread')) && /Note, staff only, Miles Farra/.test(await text(p, '.ad-thread')), 'staff notes show to staff, marked as notes')
    check(/\u20ac18\.49, card/.test(await text(p, '.ad-props')) && /ana@x\.pt/.test(await text(p, '.ad-props')), 'the details show money to the cent and the client contact')
    check(!(await rpcs(p, 'admin_ticket_chat')).length && (await rpcs(p, 'admin_ticket_chat_state')).some((a) => a.p_ticket === 'st1'), 'opening a ticket asks only whether the chat was shared, never reads it')
    // Refund from the details.
    await click(p, '.ad-actions .ui-btn--dense', 'Refund'); await wait()
    check(await p.evaluate(() => document.querySelector('.ad-form input[type=number]')?.value) === '18.49', 'refund starts from what is left')
    await p.evaluate(() => { const i = document.querySelector('.ad-form input[type=number]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '5'); i.dispatchEvent(new Event('input', { bubbles: true })) })
    await click(p, '.ad-form button', 'Send refund'); await wait()
    check((await rpcs(p, 'admin_refund')).some((a) => a.p_ticket === 'st1' && a.p_amount === 5), 'refund asks the server for that amount')
    // A note keeps the status; a reply with Ctrl Enter sets it.
    await click(p, '.ad-reply .ui-btn--dense', 'Note instead'); await p.type('.ad-reply textarea', 'Refunded 5 as goodwill'); await click(p, '.ad-reply .ui-btn--dense', 'Save note'); await wait()
    check((await rpcs(p, 'admin_reply')).some((a) => a.p_note === true && a.p_status === null), 'a note keeps the status')
    await click(p, '.ad-reply .ui-btn--dense', 'Reply instead'); await p.type('.ad-reply textarea', 'We refunded 5 euros.')
    await p.keyboard.down('Control'); await p.keyboard.press('Enter'); await p.keyboard.up('Control'); await wait()
    check((await rpcs(p, 'admin_reply')).some((a) => a.p_note === false && a.p_status === 'waiting' && /refunded 5/.test(a.p_body)), 'Ctrl Enter sends the reply and waits on them')
    // The chat: whether it was shared and who read it, then one tap to read, which the server logs.
    await click(p, '.ad-tabs button', 'Booking chat'); await wait()
    const gate = await text(p, '.ad-pane--chat')
    check(/Shared by the reporter/.test(gate) && /Opening it is logged with your name/.test(gate) && /Earlier: Vincent/.test(gate) && !(await rpcs(p, 'admin_ticket_chat')).length, `before reading: shared, logged, who read it, and nothing read yet: ${gate.slice(0, 140)}`)
    await click(p, '.ad-pane--chat .ui-btn--dense', 'Read the chat'); await wait()
    const chat = await text(p, '.ad-pane--chat')
    check((await rpcs(p, 'admin_ticket_chat')).some((a) => a.p_ticket === 'st1') && /He never turned up/.test(chat) && /You opened it at \d\d:\d\d, and that is logged/.test(chat), 'reading asks the server, which logs it, and says so')
    check(/Held back before sending, from the business: a number\./.test(chat), 'the chat shows the send the contact check held back, without words')
    await click(p, '.ad-tabs button', 'Activity'); await wait()
    check(/Booking chat read/.test(await text(p, '.ad-log')) && /Vincent/.test(await text(p, '.ad-log')), 'Activity lists every read of the chat')
    // J and K move through the queue, and the open ticket goes in the address.
    await p.evaluate(() => document.activeElement?.blur())
    await p.keyboard.press('j'); await wait(700)
    check(/ticket=st3/.test(await p.evaluate(() => location.search)) && await p.evaluate(() => document.querySelector('.ad-item.is-on')?.textContent.includes('#1040')), 'J opens the next ticket and keeps it in the address')
    await p.keyboard.press('k'); await wait(700)
    check(/ticket=st1/.test(await p.evaluate(() => location.search)), 'K goes back')
    check(p.errors.length === 0, `admin support errors ${p.errors}`)
    await p.close()

    // A chat the reporter kept private stays closed, and says so.
    p = await desk(1440, 900, '&chatshared=0')
    await click(p, '.ad-tabs button', 'Booking chat'); await wait()
    check(/Private\. The reporter did not share this chat/.test(await text(p, '.ad-pane')) && !(await p.evaluate(() => [...document.querySelectorAll('.ad-pane .ui-btn--dense')].some((b) => /Read the chat/.test(b.textContent)))), 'a private chat has no way in')
    await p.close()

    // Between 1024 and 1199 the details are a tab.
    p = await desk(1100, 800)
    check(!(await p.evaluate(() => document.querySelector('aside.ad-props'))) && await p.evaluate(() => [...document.querySelectorAll('.ad-tabs button')].map((b) => b.textContent).join('|')) === 'Conversation2|Chat|Activity|Details', 'at 1100 the details move into a tab')
    await p.close()

    // Phones: the queue, then the ticket with a way back; nothing sideways; 44 px; no text under 12 px.
    for (const [w, h] of [[390, 844], [320, 640]]) {
        p = await desk(w, h)
        check(await p.evaluate(() => Boolean(document.querySelector('.ad-queue')?.offsetParent) && !document.querySelector('.ad-ticket')), `at ${w} the queue comes first, on its own`)
        await p.evaluate(() => document.querySelector('.ad-item').click()); await wait(800)
        await p.evaluate(() => [...document.querySelectorAll('.ad-tabs button')].find((b) => /Details/.test(b.textContent)).click()); await wait(300)
        const r = await p.evaluate(() => ({
            queue: Boolean(document.querySelector('.ad-queue')?.offsetParent),
            wide: document.documentElement.scrollWidth > window.innerWidth,
            small: [...document.querySelectorAll('.ad-back, .ad-tabs button, .ui-btn--dense, .ad-select select')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 42).map((b) => b.textContent || b.getAttribute('aria-label')),
            tiny: [...document.querySelectorAll('.ad *')].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.slice(0, 20)),
            fields: [...document.querySelectorAll('.ad select, .ad textarea, .ad input')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).length,
        }))
        check(!r.queue && !r.wide, `at ${w} the ticket replaces the queue and fits`)
        check(r.small.length === 0, `touch targets at ${w}: ${r.small.join(', ')}`)
        check(r.tiny.length === 0 && r.fields === 0, `no text under 12 px, fields at 16 px at ${w}: ${r.tiny.join(', ')} ${r.fields}`)
        await p.evaluate(() => document.querySelector('.ad-back').click()); await wait(600)
        check(await p.evaluate(() => Boolean(document.querySelector('.ad-queue')?.offsetParent) && !/ticket=/.test(location.search)), `back returns to the queue at ${w}`)
        check(p.errors.length === 0, `no errors at ${w}: ${p.errors}`)
        await p.close()
    }

    // hours1: each country is answered by its own desk, in its own time.
    const PT = 'Monday to Friday, 09:00 to 18:00 Portugal time'
    const NG = 'Monday to Friday, 08:00 to 18:00 Nigeria time'
    const desks = [
        ['a Lisbon owner in Support', '/portal/support', '', '.lc-sup-desk__hours', PT],
        ['a Lagos owner in Support', '/portal/support', '&lagosareas=1', '.lc-sup-desk__hours', NG],
        ['an Accra owner in Support', '/portal/support', '&bizcountry=GH', '.lc-sup-desk__hours', NG],
        ['a Lagos owner in Help', '/portal/help', '&lagosareas=1', '.lc-help__deskhours', NG],
        ['a Lisbon owner in Help', '/portal/help', '', '.lc-help__deskhours', PT],
        ['a client in Nigeria', '/client/support', '&city=lagos', '.lc-sup-desk__hours', NG],
        ['a client in Portugal', '/client/support', '&city=porto', '.lc-sup-desk__hours', PT],
        ['Contact, in Nigeria', '/contact', '&guest=1&nobiz=1&city=lagos', '.lc-talk__waynote', NG],
        ['Contact, in Portugal', '/contact', '&guest=1&nobiz=1&city=porto', '.lc-talk__waynote', PT],
    ]
    for (const [who, path, extra, sel, want] of desks) {
        p = await open(path, 390, 844, extra)
        const got = await text(p, sel)
        const line = await text(p, '.lc-sup-desk__text, .lc-help__deskline')
        const zone = want.endsWith('Nigeria time') ? 'Nigeria time' : 'Portugal time'
        const other = zone === 'Nigeria time' ? 'Portugal time' : 'Nigeria time'
        check(got.includes(want) && !line.includes(other) && !got.includes(other), `${who}: ${want}: ${JSON.stringify({ got, line })}`)
        await p.close()
    }
}
