// Formats: online sessions, and visits at the client's place by area or by distance. A service is
// offered in person, online or at the client's place; the client picks; the booking carries the rest.

import path from 'node:path'

export default async ({ browser, url, check, server, root }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (route, extra = '', vw = 390, vh = 844) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(900)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent.trim() || '', sel)
    const click = (p, sel, label) => p.evaluate((s, l) => [...document.querySelectorAll(s)].find((b) => b.textContent.trim().includes(l))?.click(), sel, label)

    // The page says it is online, the sheet lets the client pick, the booking carries the choice.
    let p = await open('/femtos-barbearia', '&guest=1&nobiz=1&online=1')
    check(/In person or online/.test(await text(p, '.lc-pub__list')), 'the menu says a service is in person or online')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    const options = await p.evaluate(() => [...document.querySelectorAll('.lc-fmt-pick .ui-seg__btn')].map((b) => b.textContent.trim()))
    check(options.length === 2 && /Online/.test(options[1]), `the client picks in person or online: ${JSON.stringify(options)}`)
    check(!/Online session/.test(await text(p, '.lc-bk-ticket')), 'in person is the first choice, with the address')
    await click(p, '.lc-fmt-pick .ui-seg__btn', 'Online')
    await wait(200)
    check(/Online session/.test(await text(p, '.lc-bk-ticket')) && !/Rua Morais Soares/.test(await text(p, '.lc-bk-ticket')), 'online: the ticket says online session and drops the address')
    const inputs = await p.$$('.lc-bk-details input')
    if (inputs[0]) await inputs[0].type('Ana Guest')
    const email = await p.$('.lc-bk-details input[type=email]')
    if (email) await email.type('ana@guest.pt')
    const phone = await p.$('.lc-bk-details input[type=tel]')
    if (phone) await phone.type('912345678')
    await wait(300)
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(900)
    const sent = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'book_appointment').map((c) => c[2].p_mode))
    check(sent.includes('online'), `the booking is sent as online: ${JSON.stringify(sent)}`)
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&online=only')
    check(/Online/.test(await text(p, '.lc-pub__list')) && !/In person or online/.test(await text(p, '.lc-pub__list')), 'an online-only service says online')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    check(!(await p.$('.lc-fmt-pick')) && /Online session/.test(await text(p, '.lc-bk-ticket')), 'with nothing to pick, the ticket is online')
    await p.close()

    // After booking: Join instead of Directions, and the calendar invite opens the meeting.
    p = await open('/client/appointments?booking=on1', '&onlinebooking=1')
    const card = await p.evaluate(() => {
        const el = document.getElementById('booking-on1')
        return { text: el?.textContent || '', join: el?.querySelector('a[href="https://meet.example.com/femtos"]')?.textContent.trim() || '', buttons: [...(el?.querySelectorAll('.ui-btn') || [])].map((b) => b.textContent.trim()) }
    })
    check(card.join === 'Join online', `a confirmed online booking has Join online: ${card.join}`)
    check(!card.buttons.includes('Directions') && /Online session/.test(card.text), `and no directions: ${JSON.stringify(card.buttons)}`)
    const room = await p.evaluate(() => {
        const el = document.getElementById('booking-on2')
        return { card: el?.querySelector('.lc-callcard')?.textContent || '', meet: Boolean(el?.querySelector('a[href^="https://meet"]')), join: [...(el?.querySelectorAll('.ui-btn') || [])].some((b) => /Join/.test(b.textContent)) }
    })
    check(/Room opens at \d\d:\d\d/.test(room.card) && /Never recorded/.test(room.card), `a LocAppoint room says when it opens: ${room.card.slice(0, 80)}`)
    check(!room.meet && !room.join, 'and offers no way in before the room opens')
    // call1c: the client invites people by email, two at most, and can take an invite back.
    const guestRow = () => p.evaluate(() => [...document.querySelectorAll('#booking-on2 .lc-guests__email')].map((e) => e.textContent))
    await p.evaluate(() => document.querySelector('#booking-on2 .lc-guests__add')?.click())
    await wait(200)
    const typeGuest = async (address) => {
        await p.evaluate((v) => { const i = document.querySelector('#booking-on2 .lc-guests__input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })) }, address)
        await p.evaluate(() => document.querySelector('#booking-on2 .lc-guests__form button[type="submit"]')?.click())
        await wait(400)
    }
    await typeGuest('not-an-email')
    check(/Check the email address/.test(await text(p, '#booking-on2 .lc-guests__error')), 'a bad address is caught before anything is sent')
    await typeGuest('Mum@Example.com')
    check(JSON.stringify(await guestRow()) === '["mum@example.com"]', `the invited guest is listed: ${JSON.stringify(await guestRow())}`)
    const invites = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'fn' && c[1] === 'call' && c[2].action === 'invite').map((c) => c[2]))
    check(invites.length === 1 && invites[0].email === 'Mum@Example.com' && invites[0].appointment_id === 'on2', 'the invite goes to the call function for this booking')
    await p.evaluate(() => document.querySelector('#booking-on2 .lc-guests__add')?.click())
    await wait(200)
    await typeGuest('dad@example.com')
    const fullNow = await p.evaluate(() => ({ add: Boolean(document.querySelector('#booking-on2 .lc-guests__add')), note: document.querySelector('#booking-on2 .lc-guests__note')?.textContent || '' }))
    check(!fullNow.add && /4 people at most/.test(fullNow.note), 'with two guests the call is full and the invite button goes')
    await p.evaluate(() => document.querySelector('#booking-on2 .lc-guests__remove')?.click())
    await wait(400)
    check(JSON.stringify(await guestRow()) === '["dad@example.com"]', 'an invite can be taken back')
    await p.close()

    // The call page: the lobby when the room is open, its shape while it loads, the time while it waits.
    const callAt = '/b/' + 'a'.repeat(48) + '/call'
    p = await open(callAt, '&callstate=open')
    const lobby = await p.evaluate(() => ({ text: document.querySelector('.lc-call')?.textContent || '', join: [...document.querySelectorAll('.lc-call .ui-btn')].some((b) => /Join now/.test(b.textContent)) }))
    check(lobby.join && /Audio only/.test(lobby.text) && /Lawrence has not joined yet/.test(lobby.text), 'an open room shows the lobby: video or audio, who is in, Join now')
    check(p.errors.length === 0, `no page errors on the lobby: ${p.errors.join(' | ')}`)
    await p.close()
    // call1c: a guest's own link opens the lobby as a guest, and only home is behind them.
    p = await open('/join/' + 'c'.repeat(64), '&callstate=open')
    const guestLobby = await p.evaluate(() => ({ text: document.querySelector('.lc-call')?.textContent || '', back: document.querySelector('.lc-call__back')?.getAttribute('href') || '' }))
    check(/Join now/.test(guestLobby.text) && /Ana Silva and Lawrence Philip/.test(guestLobby.text) && guestLobby.back === '/', `a guest's link opens the lobby with both names, and goes back only to home: ${guestLobby.back}`)
    check(p.errors.length === 0, `no page errors for a guest: ${p.errors.join(' | ')}`)
    await p.close()

    // A service that only allows audio: no choice in the lobby, and the lobby says it is an audio call.
    p = await open(callAt, '&callstate=open&callways=audio')
    const audioOnly = await p.evaluate(() => ({ ways: Boolean(document.querySelector('.lc-call__ways')), only: document.querySelector('.lc-call__only')?.textContent || '', cam: Boolean(document.querySelector('.lc-call__toggle[aria-label*="camera"]')) }))
    check(!audioOnly.ways && /audio call/.test(audioOnly.only) && !audioOnly.cam, `an audio-only service offers no video in the lobby: ${JSON.stringify(audioOnly)}`)
    await p.close()
    p = await open(callAt, '&callstate=open&callways=video')
    check(!(await p.$('.lc-call__ways')) && !(await p.$('.lc-call__only')), 'a video-only service joins on video with no choice to make')
    await p.close()
    p = await open(callAt, '&callstate=slow')
    check(Boolean(await p.$('.lc-call[aria-busy="true"] .lc-call__preview--skel')), 'while the room loads, the lobby\'s shape shows, not a line of text')
    await p.close()
    p = await open(callAt, '&callstate=early')
    check(/The room opens at \d\d:\d\d/.test(await text(p, '.lc-call')), 'before the window, the page says when the room opens')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // A free call offered first: at the top of the page, with free times that book in a tap.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&first=1')
    await wait(1200)
    const offer = await p.evaluate(() => ({ text: document.querySelector('.lc-pub__offer')?.textContent || '', times: [...document.querySelectorAll('.lc-pub__offer-time')].map((b) => b.textContent.trim()) }))
    check(/Book a free call first/.test(offer.text) && /Plan your cut before you book/.test(offer.text) && /15 min/.test(offer.text) && /Video or audio/.test(offer.text) && /Free, no payment/.test(offer.text), `the page offers the free call first: ${offer.text.slice(0, 120)}`)
    check(offer.times.length === 3 && offer.times.every((x) => /\d\d:\d\d$/.test(x)), `with three free times: ${JSON.stringify(offer.times)}`)
    const picked = offer.times[0]?.match(/\d\d:\d\d$/)?.[0]
    await p.evaluate(() => document.querySelector('.lc-pub__offer-time')?.click())
    await wait(1200)
    const sheetText = await text(p, '.ui-sheet')
    check(/Discovery call/.test(sheetText) && sheetText.includes(picked), `a time opens the booking for that call at that time: ${picked}`)
    check(p.errors.length === 0, `no page errors on the offer: ${p.errors.join(' | ')}`)
    await p.close()

    // The owner offers a service first; only one can be.
    p = await open('/portal/services', '&first=1', 1272, 900)
    await click(p, '.biz-svc__open', 'Haircut')
    await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('.biz-svc__item.is-open .ui-switchrow')].find((r) => /Offer it first/.test(r.textContent))?.querySelector('[role="switch"]')?.click())
    await wait(1800)
    const firsts = await p.evaluate(() => {
        const ups = window.__calls.filter((c) => c[0] === 'update' && c[1] === 'services').map((c) => c[2])
        const last = (n) => ups.filter((u) => u.service_name === n).pop() || {}
        return { haircut: last('Haircut').is_first, discovery: last('Discovery call').is_first, says: document.querySelector('.biz-svc__item.is-open')?.textContent || '' }
    })
    check(firsts.haircut === true && firsts.discovery === false, `offering Haircut first takes it off the Discovery call: ${JSON.stringify({ h: firsts.haircut, d: firsts.discovery })}`)
    check(/Book a visit first/.test(firsts.says), 'and the switch says how it shows on the page')
    await p.close()

    // contact2c: a free first call is capped at 15 minutes. The editor says so before saving anything
    // longer, and an ended free call says why it ended.
    p = await open('/portal/services', '&first=1', 1272, 900)
    await click(p, '.biz-svc__open', 'Discovery call')
    await wait(300)
    const capHint = await p.evaluate(() => document.querySelector('.biz-svc__item.is-open')?.textContent || '')
    check(/Free first calls last up to 15 minutes/.test(capHint), 'a free first call says how long it can be')
    check(/ends at 15 min, as free calls do/.test(capHint) && !/closes 15 min after/.test(capHint), 'and its call settings say it ends at the cap')
    await p.evaluate(() => [...document.querySelectorAll('.biz-svc__item.is-open .ui-chip')].find((c) => /^30 min$/.test(c.textContent.trim()))?.click())
    await wait(1800)
    const capped = await p.evaluate(() => ({
        text: document.querySelector('.biz-svc__item.is-open')?.textContent || '',
        saved30: window.__calls.some((c) => c[0] === 'update' && c[1] === 'services' && c[2]?.service_name === 'Discovery call' && Number(c[2]?.duration_minutes) === 30),
    }))
    check(!capped.saved30, `a free call is not saved longer than 15 minutes: ${JSON.stringify({ saved30: capped.saved30 })}`)
    await p.close()
    p = await open(callAt, '&callstate=ended&callfree=1')
    check(/Free first calls last up to 15 minutes/.test(await text(p, '.lc-call')), 'an ended free call says it lasts up to 15 minutes')
    await p.close()

    // contact2d: a visit is called through LocAppoint, audio only, from 2 hours before to 1 hour after.
    // The page's clock is pinned so Jameson's 10:00 visit is 30 minutes away, or 4 hours away.
    const pinned = async (route, hhmm, extra = '', vw = 390, vh = 844) => {
        const pg = await browser.newPage()
        pg.errors = []
        pg.on('pageerror', (e) => pg.errors.push(e.message))
        await pg.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        const at = new Date(); at.setUTCHours(Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)), 0, 0)
        await pg.evaluateOnNewDocument((target) => {
            const Real = Date
            const shift = target - Real.now()
            class Shifted extends Real {
                constructor(...a) { super(...(a.length ? a : [Real.now() + shift])) }
                static now() { return Real.now() + shift }
            }
            window.Date = Shifted
        }, at.getTime())
        await pg.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(1200)
        return pg
    }
    p = await pinned('/portal?booking=p1', '09:30', '&chat=1')
    const tile = await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].find((a) => /^Call$/.test(a.textContent.trim()))?.getAttribute('href') || '')
    check(tile === '/call/p1', `with no number to dial, the owner calls the visit through LocAppoint: ${tile}`)
    await p.close()
    p = await pinned('/portal?booking=p1', '05:30', '&chat=1')
    check(!(await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].some((a) => /^Call$/.test(a.textContent.trim())))), 'more than 2 hours before, there is no call yet')
    await p.close()
    p = await pinned('/chat/p1', '09:30', '&chat=1')
    const ring = await p.evaluate(() => document.querySelector('.lc-chat__call[aria-label^="Call"]')?.getAttribute('aria-label') || '')
    check(/^Call Jameson through LocAppoint$/.test(ring), `the chat offers the call too: ${ring}`)
    await p.close()
    p = await open(callAt, '&callkind=visit')
    const vlobby = await text(p, '.lc-call')
    check(/phone rings when you call\. The chat shows you called/.test(vlobby) && /Call Lawrence/.test(vlobby) && /No numbers shared/.test(vlobby) && /An audio call/.test(vlobby), `the lobby says it rings them, audio only, no numbers: ${vlobby.slice(0, 200)}`)
    await p.close()
    p = await open(callAt, '&callkind=visit&callstate=early')
    check(/You can call from \d\d:\d\d/.test(await text(p, '.lc-call')) && /2 hours before the visit/.test(await text(p, '.lc-call')), 'before the window, it says when calling opens')
    check(p.errors.length === 0, `no page errors on a visit call: ${p.errors.join(' | ')}`)
    await p.close()

    // Today brings the next room call forward: when, who, the way in, and the free first call tagged.
    // The page's clock is moved to midday so the call is always 8 minutes away, whatever the hour.
    p = await browser.newPage()
    p.errors = []
    p.on('pageerror', (e) => p.errors.push(e.message))
    await p.setViewport({ width: 1272, height: 900 })
    const noon = new Date(); noon.setUTCHours(12, 0, 0, 0)
    await p.evaluateOnNewDocument((target) => {
        const Real = Date
        const shift = target - Real.now()
        class Shifted extends Real {
            constructor(...a) { super(...(a.length ? a : [Real.now() + shift])) }
            static now() { return Real.now() + shift }
        }
        window.Date = Shifted
    }, noon.getTime())
    await p.goto(`${url}/?path=${encodeURIComponent('/portal')}&callsoon=1`, { waitUntil: 'networkidle0' })
    await wait(1500)
    const nextCall = await p.evaluate(() => ({ text: document.querySelector('.biz-nextcall')?.textContent || '', join: document.querySelector('.biz-nextcall a[href*="/call/c1"]')?.textContent.trim() || '' }))
    {
        check(/Next call in [78] min, room open/.test(nextCall.text) && /Tolu Adeyemi/.test(nextCall.text) && /2 people/.test(nextCall.text) && /video or audio/.test(nextCall.text), `Today shows the next call: ${nextCall.text.slice(0, 120)}`)
        check(nextCall.join === 'Join', 'with a compact way into the room, beside the person')
        check(/Tolu is not in the room yet/.test(nextCall.text), 'and says the client is not in yet')
        const row = await p.evaluate(() => [...document.querySelectorAll('.biz-agenda__row')].find((r) => /Funmi Bello/.test(r.textContent))?.textContent || '')
        check(/Discovery call, audio/.test(row) && /Free/.test(row), `the day tags the free first call and its way: ${row}`)
        await p.evaluate(() => document.querySelector('.biz-nextcall__open')?.click())
        await wait(700)
        check(/Tolu Adeyemi/.test(await text(p, '.ui-sheet')), 'Booking opens the call\'s booking sheet')
    }
    check(p.errors.length === 0, `no page errors on Today: ${p.errors.join(' | ')}`)
    await p.close()

    // At the client's place: the client picks it, gives the area and address, sees the travel fee.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&home=1')
    check(/In person or at your place/.test(await text(p, '.lc-pub__list')), 'the menu says in person or at your place')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    await click(p, '.lc-fmt-pick .ui-seg__btn', 'At your place')
    await wait(300)
    const homeTicket = await text(p, '.lc-bk-ticket')
    check(/At your place/.test(homeTicket) && /Travel to you/.test(homeTicket) && /€23/.test(homeTicket), `the ticket says at your place, with the travel fee in the total: ${homeTicket}`)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-fmt-visit'))), 'and asks where to come')
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(400)
    check(/Pick your area/.test(await p.evaluate(() => document.body.textContent)), 'no booking without the area and address')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // With address search on: the client picks the address, the area comes from it, and the distance is checked.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&home=1&places=1&radius=1')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    await click(p, '.lc-fmt-pick .ui-seg__btn', 'At your place')
    await wait(500)
    const search = await p.$('.lc-place input')
    check(Boolean(search), 'with search on, the client types the address and picks it')
    if (search) await search.type('Rua Brito')
    await wait(900)
    await p.evaluate(() => [...document.querySelectorAll('.lc-place__option')].find((o) => o.textContent.includes('Brito'))?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    await wait(500)
    const reach = await text(p, '.lc-place-reach')
    check(/Rua Brito Capelo 200/.test(await text(p, '.lc-place-picked')) && /Matosinhos/.test(reach), `the picked address shows with its area: ${reach}`)
    check(/Matosinhos/.test(await text(p, '.lc-bk-ticket')), 'the ticket takes the area from the address')
    const unit = await p.$('.lc-fmt-visit input[autocomplete="address-line2"]')
    if (unit) await unit.type('2 Esq')
    const homeInputs = await p.$$('.lc-bk-details input')
    if (homeInputs[0]) await homeInputs[0].type('Ana Guest')
    const homeEmail = await p.$('.lc-bk-details input[type=email]')
    if (homeEmail) await homeEmail.type('ana@guest.pt')
    const homePhone = await p.$('.lc-bk-details input[type=tel]')
    if (homePhone) await homePhone.type('912345678')
    await wait(300)
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(900)
    const homeSent = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'book_appointment').map((c) => c[2]).pop() || {})
    check(homeSent.p_client_zone === 'Matosinhos' && homeSent.p_client_place_id === 'ChIJnear00000001' && Math.abs(homeSent.p_client_lat - 41.1821) < 0.001, `the booking carries the area, the place and the spot: ${JSON.stringify({ z: homeSent.p_client_zone, id: homeSent.p_client_place_id })}`)
    check(homeSent.p_client_address === 'Rua Brito Capelo 200, 2 Esq, 4450-073 Matosinhos', `floor and door go after the street: ${homeSent.p_client_address}`)
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&home=1&places=1&radius=1')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    await click(p, '.lc-fmt-pick .ui-seg__btn', 'At your place')
    await wait(500)
    const farSearch = await p.$('.lc-place input')
    if (farSearch) await farSearch.type('Rua de Camilo')
    await wait(900)
    await p.evaluate(() => [...document.querySelectorAll('.lc-place__option')].find((o) => o.textContent.includes('Camilo'))?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    await wait(500)
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-place-reach.is-out'))) && /24\.2 km/.test(await text(p, '.lc-place-reach')), 'too far: the client sees how far, before booking')
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(400)
    check(!(await p.evaluate(() => window.__calls.some((c) => c[0] === 'rpc' && c[1] === 'book_appointment'))), 'and cannot book it')
    await p.close()

    // geo5: the drive by road from the shop: shown to the client, its minutes held free, its fee on the
    // price and the booking, all through the quote the database checks.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&home=1&places=1&radius=1&road=1')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    await click(p, '.lc-fmt-pick .ui-seg__btn', 'At your place')
    await wait(500)
    const roadSearch = await p.$('.lc-place input')
    if (roadSearch) await roadSearch.type('Rua Brito')
    await wait(900)
    await p.evaluate(() => [...document.querySelectorAll('.lc-place__option')].find((o) => o.textContent.includes('Brito'))?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    await wait(900)
    check(/9\.4 km by road, about 25 min/.test(await text(p, '.lc-place-reach')), `the client sees the drive by road: ${await text(p, '.lc-place-reach')}`)
    const roadSlots = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'get_available_slots').map((c) => c[2]).pop() || {})
    check(roadSlots.p_travel_minutes === 25, `free times leave room for the drive: ${roadSlots.p_travel_minutes}`)
    check(/7\.50/.test(await text(p, '.lc-bk-ticket')), `the ticket shows the travel fee by road: ${await text(p, '.lc-bk-ticket')}`)
    const roadQuote = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'payment_quote').map((c) => c[2]).pop() || {})
    check(roadQuote.p_travel_quote === '00000000-0000-4000-8000-0000000000q1', 'the price is asked with the quote')
    const roadInputs = await p.$$('.lc-bk-details input')
    if (roadInputs[0]) await roadInputs[0].type('Ana Guest')
    const roadEmail = await p.$('.lc-bk-details input[type=email]')
    if (roadEmail) await roadEmail.type('ana@guest.pt')
    const roadPhone = await p.$('.lc-bk-details input[type=tel]')
    if (roadPhone) await roadPhone.type('912345678')
    await wait(300)
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(900)
    const roadSent = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'book_appointment').map((c) => c[2]).pop() || {})
    check(roadSent.p_travel_quote === '00000000-0000-4000-8000-0000000000q1', `the booking carries the quote: ${roadSent.p_travel_quote}`)
    check(p.errors.length === 0, `road: no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/portal/services', '&home=1&places=1&radius=1')
    const priceSwitch = await p.evaluate(() => [...document.querySelectorAll('.biz-travel')].map((e) => e.textContent).join(''))
    check(/Charge travel by distance/.test(priceSwitch), `geo5: Services offers travel charged by distance: ${priceSwitch.slice(0, 80)}`)
    await p.evaluate(() => document.querySelector('.biz-travel [role="switch"], .biz-travel input[type="checkbox"]')?.click())
    await wait(700)
    const priced = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'update' && c[1] === 'businesses').map((c) => c[2]).pop() || {})
    check(priced.travel_per_km === 0.5 && priced.travel_min === 5 && priced.travel_max === 25 && priced.travel_base === 3, `switched on, it starts from sensible amounts: ${JSON.stringify(priced)}`)
    check(await p.evaluate(() => document.querySelectorAll('.biz-travel__grid .ui-field').length === 4) && /A 10 km drive costs €8/.test(await text(p, '.biz-travel')), `the four amounts and an example: ${await text(p, '.biz-travel')}`)
    await p.close()

    p = await open('/portal/services', '&home=1&places=1&radius=1')
    const reachText = await p.evaluate(() => document.querySelector('.biz-reach')?.textContent || '')
    check(/Or by distance from your shop/.test(reachText) && /up to 10 km away/.test(reachText), `Services sets how far the business travels from its shop: ${reachText.slice(0, 120)}`)
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-reach .ui-chip.is-selected')].map((c) => c.textContent.trim()).join() === '10 km'), 'the distance is a choice of chips')
    await p.close()

    p = await open('/portal/services', '&home=1')
    await wait(400)
    const noSearch = await p.evaluate(() => document.body.textContent)
    // geo2: the shop can be pinned with the phone's position, so distance works without Google too.
    check(Boolean(await p.$('.biz-reach .biz-pin')) && /Use where I am now/.test(noSearch) && !(await p.$('.biz-reach .lc-place')) && !/not switched on/.test(noSearch), 'without address search, owners pin the shop where they stand; no Google field, no talk of a setting they cannot change')
    await p.close()

    // On the way: the client sees minutes and steps, never a place.
    p = await open('/client/appointments?booking=hm2', '&trip=1')
    const tripText = await p.evaluate(() => document.querySelector('#booking-hm2 .lc-trip')?.textContent || '')
    check(/is on the way/.test(tripText) && /About 1[12] min/.test(tripText) && /Arriving around \d{2}:\d{2}/.test(tripText), `the client follows the minutes: ${tripText.slice(0, 120)}`)
    check(/never where they are/.test(tripText) && !/\d+\.\d{3,}/.test(tripText), 'and only minutes, never a position')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // The business: On my way, minutes picked by hand when location is off, then Arrived.
    p = await open('/portal/calendar?booking=tr1', '&trip=1')
    await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok, fail) => fail({ code: 1 }) })
    check(/On my way/.test(await text(p, '.biz-trip')), 'a visit at the client\'s place today offers On my way')
    await click(p, '.biz-trip .ui-btn', 'On my way')
    await wait(600)
    await click(p, '.biz-trip .ui-chip', '15 min')
    await wait(600)
    check(/The client sees about 1[45] min/.test(await text(p, '.biz-trip')), `with location off, the business picks the minutes: ${await text(p, '.biz-trip')}`)
    await click(p, '.biz-trip .ui-btn', 'Arrived')
    await wait(600)
    check(/Arrived at \d{2}:\d{2}\. The client was told\./.test(await text(p, '.biz-trip__done')), 'Arrived ends the trip and tells the client')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/client/appointments?booking=hm1', '&homebooking=1')
    const homeCard = await p.evaluate(() => {
        const el = document.getElementById('booking-hm1')
        return { text: el?.textContent || '', buttons: [...(el?.querySelectorAll('.ui-btn') || [])].map((b) => b.textContent.trim()) }
    })
    check(/comes to Rua das Flores 12, Matosinhos/.test(homeCard.text) && !homeCard.buttons.includes('Directions'), `a home visit says where the business comes, with no directions: ${homeCard.text.slice(0, 160)}`)
    await p.close()

    p = await open('/portal/services', '&home=1')
    check(await p.evaluate(() => /Where you go/.test(document.body.textContent)), 'Services asks where the business travels once a service is at the client\'s place')
    await p.close()

    // Groups: the client says how many people; time and price follow; the booking carries it.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&group=1')
    check(/Up to 4 people, priced per person/.test(await text(p, '.lc-pub__list')), 'the menu says the service takes groups and how it is priced')
    await click(p, '.lc-pub__svc', 'Haircut')
    await wait(900)
    const sizes = await p.evaluate(() => [...document.querySelectorAll('.lc-bk-people .ui-chip')].map((c) => c.textContent.trim()))
    check(JSON.stringify(sizes) === JSON.stringify(['Just me', '2', '3', '4']), `the client picks how many people: ${JSON.stringify(sizes)}`)
    await click(p, '.lc-bk-people .ui-chip', '3')
    await wait(700)
    check(/1 h 30 min in all, priced per person/.test(await text(p, '.lc-bk-people__note')), `three people take three times as long: ${await text(p, '.lc-bk-people__note')}`)
    check(/Haircut for 3 people/.test(await text(p, '.lc-bk-service')) && /54/.test(await text(p, '.lc-bk-service')), `the service line says three people and three prices: ${await text(p, '.lc-bk-service')}`)
    check(await p.evaluate(() => window.__calls.some((c) => c[0] === 'rpc' && c[1] === 'get_available_slots' && c[2].p_people === 3)), 'free times are asked for the whole group')
    check(!(await p.$('.lc-bk-extras:not(.lc-bk-people)')), 'extras are not offered to a group')
    await p.evaluate(() => document.querySelector('.lc-bk-slot')?.click())
    await click(p, '.ui-btn, .btn', 'Continue')
    await wait(700)
    const groupInputs = await p.$$('.lc-bk-details input')
    if (groupInputs[0]) await groupInputs[0].type('Ana Guest')
    const groupEmail = await p.$('.lc-bk-details input[type=email]')
    if (groupEmail) await groupEmail.type('ana@guest.pt')
    const groupPhone = await p.$('.lc-bk-details input[type=tel]')
    if (groupPhone) await groupPhone.type('912345678')
    await wait(300)
    await click(p, '.ui-btn', 'Confirm booking')
    await wait(900)
    const groupSent = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'book_appointment').map((c) => c[2]).pop() || {})
    check(groupSent.p_people === 3 && groupSent.p_addon_ids === null, `the booking is for three people and no extras: ${groupSent.p_people}`)
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/portal/services', '&group=1')
    check(/Up to 4 people/.test(await text(p, '.biz-svc')), 'Services lists the service as taking groups')
    await p.close()

    // An online service uses a LocAppoint room by default, so there is no meeting link to ask for.
    p = await open('/portal/services', '&online=1', 1272, 900)
    check(!(await p.$('.biz-sh__meet input[type="url"], #meet-title')), 'with every online service in a room, Services asks for no meeting link')
    await click(p, '.biz-svc__open', 'Haircut')
    await wait(300)
    const callBox = await p.evaluate(() => ({ text: document.querySelector('.biz-svc__call')?.textContent || '', switches: [...document.querySelectorAll('.biz-svc__call [role="switch"]')].map((i) => ({ on: i.getAttribute('aria-checked') === 'true', off: i.disabled })) }))
    check(/A LocAppoint room/.test(callBox.text) && /My own link/.test(callBox.text) && callBox.switches.length === 2 && callBox.switches.every((s) => s.on && !s.off), `an online service has the call settings, video and audio both on: ${JSON.stringify(callBox.switches)}`)
    await p.evaluate(() => document.querySelectorAll('.biz-svc__call [role="switch"]')[1].click())
    await wait(1600)
    const ways = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'update' && c[1] === 'services' && c[2].service_name === 'Haircut').map((c) => c[2]).pop() || {})
    check(JSON.stringify(ways.call_ways) === '["video"]' && ways.call_via === 'room', `turning audio off saves video only: ${JSON.stringify(ways.call_ways)}`)
    check(await p.evaluate(() => document.querySelectorAll('.biz-svc__call [role="switch"]')[0].disabled), 'and the last way in cannot be turned off')
    await click(p, '.biz-svc__call .ui-chip', 'My own link')
    await wait(1600)
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-sh__meet input'))), 'choosing their own link brings back the meeting link field')
    check((await p.evaluate(() => window.__calls.filter((c) => c[0] === 'update' && c[1] === 'services' && c[2].service_name === 'Haircut').map((c) => c[2]).pop() || {})).call_via === 'link', 'and saves it')
    check(p.errors.length === 0, `no page errors on Services: ${p.errors.join(' | ')}`)
    await p.close()
    p = await open('/portal/services', '&online=1&ownlink=1')
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-sh__meet input'))), 'a service on its own link asks for the meeting link')
    await p.close()

    // The time on the client's own clock.
    const formats = await server.ssrLoadModule(path.join(root, 'src', 'services', 'formats.js'))
    check(formats.yourTime({ dateKey: '2026-10-09', minutes: 600, timeZone: 'Europe/Lisbon' }, 'Africa/Lagos') === null, 'Lisbon and Lagos share a clock in October, so nothing to say')
    check(formats.yourTime({ dateKey: '2027-01-15', minutes: 600, timeZone: 'Europe/Lisbon' }, 'Africa/Lagos') === '11:00 your time', 'in winter Lagos is an hour ahead of Lisbon')
    check(formats.yourTime({ dateKey: '2026-10-09', minutes: 1410, timeZone: 'Europe/Lisbon' }, 'Asia/Tokyo') === '07:30 your time, Sat 10 Oct', 'a late session can be the next day for the client')
    check(formats.yourTime({ dateKey: '2026-10-09', minutes: 600, timeZone: 'Europe/Lisbon' }, 'Europe/Berlin') === '11:00 your time', 'Berlin is an hour ahead')
    check(formats.yourTime({ dateKey: '2026-10-09', minutes: 600, timeZone: 'Europe/Lisbon' }, 'Europe/Lisbon') === null, 'same clock, nothing to say')
    check(/^05:00 your time/.test(formats.yourTime({ dateKey: '2026-10-09', minutes: 600, timeZone: 'Europe/Lisbon' }, 'America/New_York') || ''), 'New York is five hours behind')
    const own = { services: { call_via: 'link' } }
    check(formats.joinLink({ ...own, mode: 'online', status: 'pending', meeting_url: 'https://x.y/z' }) === null && formats.joinLink({ ...own, mode: 'online', status: 'confirmed', meeting_url: 'https://x.y/z' }) === 'https://x.y/z', 'the owner\'s own link only once confirmed')
    check(formats.isCallRoom({ mode: 'online' }) && formats.isCallRoom({ mode: 'online', call_room: true }) && !formats.isCallRoom({ mode: 'online', call_room: false }) && !formats.isCallRoom({ mode: 'online', ...own }) && !formats.isCallRoom({ mode: 'at_business' }), 'online means a LocAppoint room unless the service keeps its own link')
    check(formats.joinLink({ mode: 'online', status: 'confirmed', meeting_url: 'https://x.y/z' }) === null, 'a room booking never hands out the owner\'s link')
    check(formats.zonedInstant({ dateKey: '2026-11-26', minutes: 660, timeZone: 'Africa/Lagos' }) === Date.UTC(2026, 10, 26, 10, 0), '11:00 in Lagos is 10:00 UTC')
    check(formats.zonedInstant({ dateKey: '2026-07-01', minutes: 660, timeZone: 'Europe/Lisbon' }) === Date.UTC(2026, 6, 1, 10, 0), '11:00 in Lisbon in summer is 10:00 UTC')
}
