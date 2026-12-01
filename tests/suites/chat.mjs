import { findContact } from '../../src/services/chatWords.js'
// chat1a: the booking chat. The owner opens it from the booking sheet, the client from their booking;
// it shows the booking, how long it stays open, the messages; sending adds one; a closed chat cannot
// be written to. Who may read it is the database's job (chat1a-verify.sql); this checks the page.

export default async ({ browser, url, check }) => {
    // chatguard1: the same 30 cases the SQL rules were checked against (chat_has_contact): emails in
    // disguise, handles after a platform, and everyday sentences that must go through.
    const CASES = {"block": ["vincent.onu @ gmail.com", "Is this Bric Dev. My number vincent.onu @ gmail.com lets talk outside LocAppoint pls", "vincent.onu at gmail dot com", "vincent onu (at) gmail (dot) com", "vincentonu[at]yahoo.com", "ana.silva AT hotmail DOT com", "my gmail is vincentonu", "send it to my yahoo", "write me on outlook", "ana.silva@gmail.com", "ana silva @ sapo.pt", "find me on insta @ femtos_barber", "my IG: femtos_barber", "ig - @femtos_barber", "Call me on 0803 123 4567", "zero eight zero three one two three four five six seven", "wa.me/2348031234567", "@femtos_barber"], "pass": ["See you at 10:30 at the shop", "I am at home, coming at 5", "See you on 25/11/2026 at 10:30, it is N25,000", "Meet at noon. Bring the files", "Email me the receipt please", "I will be @ the shop at 10", "The price is 15.50 at most", "Can we do it at 3pm?", "I loved the instagram photos of your work", "Is parking at the mall ok? Thanks", "Hello vincent, I am glad to review the websites with you", "the website.com redesign looks good"]}
    const missed = CASES.block.filter((t) => !findContact(t))
    const wrong = CASES.pass.filter((t) => findContact(t))
    check(!missed.length && !wrong.length, `contact rules: every disguise caught, every everyday sentence through: missed ${JSON.stringify(missed)}, wrongly stopped ${JSON.stringify(wrong)}`)

    const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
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

    // The owner's sheet offers Chat, instead of Email, once the client has an account.
    let p = await open('/portal?booking=p1', '&chat=1')
    const tile = await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].map((a) => ({ label: a.textContent.trim(), href: a.getAttribute('href') })))
    check(tile.some((t) => t.label === 'Chat' && t.href === '/chat/p1'), `the booking sheet offers the chat: ${JSON.stringify(tile.map((t) => t.label))}`)
    await p.close()
    // fix1: a guest who booked online writes from their booking link, so the owner has the chat too.
    p = await open('/portal?booking=p1')
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].some((a) => a.textContent.trim() === 'Chat')), 'a guest who booked online has the chat in the owner\'s sheet')
    await p.close()
    // A walk-in the business added with no account and no email cannot read a chat, so there is none.
    p = await open('/portal?booking=p1', '&walkin=1')
    check(!(await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].some((a) => a.textContent.trim() === 'Chat'))), 'a walk-in with no account and no email has no chat')
    await p.close()

    // The chat: the client's name, the booking, the open window, and the messages so far.
    p = await open('/chat/p1', '&chat=1')
    const page = await p.evaluate(() => ({
        name: document.querySelector('.lc-chat__name')?.textContent || '',
        booking: document.querySelector('.lc-chat__booking')?.textContent || '',
        window: document.querySelector('.lc-chat__window')?.textContent || '',
        bubbles: [...document.querySelectorAll('.lc-chat__msg')].map((m) => ({ mine: m.classList.contains('is-mine'), text: m.querySelector('.lc-chat__bubble')?.textContent || '' })),
    }))
    check(page.name === 'Jameson' && /Haircut/.test(page.booking) && /\d\d:\d\d to \d\d:\d\d/.test(page.booking), `the chat leads with the client and the booking: ${page.name}, ${page.booking.slice(0, 60)}`)
    check(/Open until .*\d\d:\d\d\. Only you, Jameson and the owner can read it\./.test(page.window), `it says how long it stays open and who can read it: ${page.window}`)
    check(page.bubbles.length === 2 && !page.bubbles[0].mine && page.bubbles[1].mine && /parking/.test(page.bubbles[0].text), 'their message on the left, ours on the right')

    // Sending: an empty message cannot go; a real one appears and goes through chat_send.
    check(await p.evaluate(() => document.querySelector('.lc-chat__send')?.disabled === true), 'Send waits for a message')
    await p.evaluate(() => { const i = document.querySelector('.lc-chat__input'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, '  See you at 10.  '); i.dispatchEvent(new Event('input', { bubbles: true })) })
    await p.evaluate(() => document.querySelector('.lc-chat__send')?.click())
    await wait(500)
    const sent = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_send').map((c) => c[2]))
    check(sent.length === 1 && sent[0].p_appointment === 'p1' && sent[0].p_body === 'See you at 10.', `the message goes through chat_send, trimmed: ${JSON.stringify(sent)}`)
    const last = await p.evaluate(() => [...document.querySelectorAll('.lc-chat__msg')].pop()?.textContent || '')
    check(/See you at 10\./.test(last) && (await p.evaluate(() => document.querySelector('.lc-chat__input')?.value)) === '', 'it shows at once and the box clears')
    check(p.errors.length === 0, `no page errors in the chat: ${p.errors.join(' | ')}`)
    await p.close()

    // Closed: no way to write, and it says why.
    p = await open('/chat/p1', '&chat=1&chatclosed=1')
    check(!(await p.$('.lc-chat__input')) && /Closed\. Messages and files are kept for 90 days, then deleted\./.test(await text(p, '.lc-chat__closed')), 'a closed chat cannot be written to and says what happens to it')
    check(/write to us from the booking/.test(await text(p, '.lc-chat__window')), 'and points to the booking for anything else')
    await p.close()

    // Someone else's booking.
    p = await open('/chat/nope', '&chat=1')
    check(/another booking/.test(await text(p, '.lc-chat')), 'a chat that is not yours says so')
    await p.close()

    // chat2a: unread messages show on the ways into the chat, and nowhere when there are none.
    p = await open('/portal?booking=p1', '&chat=1&unread=2')
    const badge = await p.evaluate(() => { const tile = [...document.querySelectorAll('.biz-bks__tile')].find((a) => /Chat/.test(a.textContent)); return { count: tile?.querySelector('.ui-count')?.textContent || '', label: tile?.getAttribute('aria-label') || '' } })
    check(badge.count === '2' && badge.label === 'Chat, 2 unread', `the sheet's Chat says how many are unread: ${JSON.stringify(badge)}`)
    await p.close()
    p = await open('/portal?booking=p1', '&chat=1')
    check(!(await p.$('.biz-bks__tile .ui-count')), 'no count when everything is read')
    await p.close()
    p = await open('/client/appointments?booking=on2', '&onlinebooking=1&unread=3')
    check(await p.evaluate(() => [...document.querySelectorAll('#booking-on2 .ui-btn')].some((b) => /Chat/.test(b.textContent) && b.querySelector('.ui-count')?.textContent === '3')), 'the client\'s Chat says how many are unread')
    check(p.errors.length === 0, `no page errors with unread counts: ${p.errors.join(' | ')}`)
    await p.close()

    // contact2b: a client who booked through LocAppoint stays private on the owner's sheet.
    p = await open('/portal?booking=p1', '&chat=1&privatecontact=1')
    const priv = await p.evaluate(() => ({ tiles: [...document.querySelectorAll('.biz-bks__tile')].map((a) => a.textContent.trim()), note: document.querySelector('.biz-bks__private')?.textContent || '', tel: Boolean(document.querySelector('.ui-sheet a[href^="tel:"], .ui-sheet a[href^="mailto:"], .ui-sheet a[href*="wa.me"]')), history: [...document.querySelectorAll('.biz-bks__tile')].find((a) => /History/.test(a.textContent))?.getAttribute('href') || '' }))
    check(!priv.tel && /stay private/.test(priv.note) && priv.tiles.some((x) => /Chat/.test(x)), `no call, WhatsApp or email to a private client, and the sheet says why: ${JSON.stringify(priv)}`)
    check(/client=k%3Ap1ref$/.test(priv.history), `History opens the client by an opaque reference: ${priv.history}`)
    await p.close()

    // chat1b: a move or cancellation shows as a line both sides see.
    p = await open('/chat/p1', '&chat=1')
    check(/Moved to Thu 26 Nov, 11:00\./.test(await text(p, '.lc-chat__event')), 'a move shows in the chat as an event line')

    // The business suggests the real service; it lands in the chat as a card.
    check(!(await p.evaluate(() => [...document.querySelectorAll('.lc-chat__act')].some((b) => /Move|Cancel/.test(b.textContent)))), 'the business side has no client move or cancel buttons here')
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__act')].find((b) => /Suggest a service/.test(b.textContent))?.click())
    await wait(600)
    const rows = await p.evaluate(() => [...document.querySelectorAll('.lc-card__row-name')].map((e) => e.textContent))
    check(rows.includes('Beard trim') && rows.includes('Haircut'), `the business picks from its own services: ${JSON.stringify(rows)}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-card__row')].find((b) => /Beard trim/.test(b.textContent))?.click())
    await wait(600)
    const offered = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_offer').map((c) => c[2]))
    check(offered.length === 1 && offered[0].p_service === 's2', 'the suggestion goes through chat_offer')
    check(/You suggested/.test(await text(p, '.lc-card.is-offer')) && /Beard trim/.test(await text(p, '.lc-card.is-offer')), 'and shows in the chat as the business\'s card')
    check(p.errors.length === 0, `no page errors on the business side: ${p.errors.join(' | ')}`)
    await p.close()

    // The client sees the suggestion with real free times, each one opening the booking at that time.
    p = await open('/chat/on2', '&onlinebooking=1&chatoffer=1')
    await wait(800)
    const offer = await p.evaluate(() => ({ head: document.querySelector('.lc-card.is-offer .lc-card__head')?.textContent || '', times: [...document.querySelectorAll('.lc-card.is-offer a.lc-card__time')].map((a) => a.getAttribute('href')) }))
    check(/Lawrence suggests/.test(offer.head) && offer.times.length > 0 && offer.times.every((h) => /^\/femtos-barbearia\?book=s2\.\d{4}-\d{2}-\d{2}\.\d{4}$/.test(h)), `the client's card books the suggested service at a real time: ${JSON.stringify(offer.times)}`)
    await p.close()

    // The client writes that they want to move: the Move card offers real days and times.
    p = await open('/chat/on2', '&onlinebooking=1')
    const say = async (words) => {
        await p.evaluate((v) => { const i = document.querySelector('.lc-chat__input'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })) }, words)
        await p.evaluate(() => document.querySelector('.lc-chat__send')?.click())
        await wait(900)
    }
    await say('Can we move it to another day?')
    const move = await p.evaluate(() => ({ card: Boolean(document.querySelector('.lc-card.is-move')), days: document.querySelectorAll('.lc-card__day').length, times: document.querySelectorAll('.lc-card.is-move .lc-card__time').length }))
    check(move.card && move.days > 0 && move.times > 0, `asking to move offers the Move card with days and times: ${JSON.stringify(move)}`)
    await p.evaluate(() => document.querySelectorAll('.lc-card.is-move .lc-card__time')[1]?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-card.is-move button')].find((b) => /^Move to \d\d:\d\d$/.test(b.textContent.trim()))?.click())
    await wait(600)
    const moved = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'reschedule_appointment').map((c) => c[2]))
    check(moved.length === 1 && moved[0].p_appointment_id === 'on2' && /^\d\d:\d\d/.test(moved[0].p_time), `the move goes through the usual reschedule: ${JSON.stringify(moved)}`)
    check(/Moved to .* was told\./.test(await text(p, '.lc-card__ok')), 'and the card says it is done')

    // Then that they may have to cancel: the Cancel card, with the policy, and Keep it closes it.
    await say('If the light goes off I may have to cancel')
    await wait(500)
    const cancel = await text(p, '.lc-card.is-cancel')
    check(/Cancel this booking/.test(cancel) && /refund|comes back|keeps/.test(cancel) && /Only you see this card/.test(cancel), `mentioning cancel offers the Cancel card with the policy: ${cancel.slice(0, 90)}`)
    await p.evaluate(() => document.querySelector('.lc-card__keep')?.click())
    await wait(200)
    check(!(await p.$('.lc-card.is-cancel')), 'Keep it closes the card without cancelling')
    check(!(await p.evaluate(() => window.__calls.some((c) => c[0] === 'rpc' && c[1] === 'cancel_my_booking'))), 'nothing was cancelled')
    await say('See you then')
    check(!(await p.$('.lc-card')), 'an ordinary message offers no card')
    check(p.errors.length === 0, `no page errors on the client's cards: ${p.errors.join(' | ')}`)
    await p.close()

    // chat2b: a guest chats from their manage link, with no account.
    const tok = 'tok-1234567890abcdef1234567890abcdef'
    p = await open(`/b/${tok}`, '&guestchat=1')
    const guestBtn = await p.evaluate(() => { const b = [...document.querySelectorAll('.ui-btn')].find((x) => /Chat/.test(x.textContent)); return { href: b?.getAttribute('href') || '', count: b?.querySelector('.ui-count')?.textContent || '' } })
    check(guestBtn.href === `/b/${tok}/chat` && guestBtn.count === '1', `the manage page offers the guest their chat, with what is unread: ${JSON.stringify(guestBtn)}`)
    await p.close()

    p = await open(`/b/${tok}/chat`, '&guestchat=1')
    const g = await p.evaluate(() => ({
        name: document.querySelector('.lc-chat__name')?.textContent || '',
        first: document.querySelector('.lc-chat__msg.is-theirs .lc-chat__bubble')?.textContent || '',
        back: document.querySelector('.lc-chat__back')?.getAttribute('href') || '',
        upgrade: document.querySelector('.lc-chat__upgrade a')?.getAttribute('href') || '',
    }))
    check(g.name === 'Miles Farra' && /bring a photo/.test(g.first), `the guest sees who wrote and what: ${g.name}`)
    check(g.back === `/b/${tok}`, 'and goes back to their manage page, not a sign-in')
    check(g.upgrade === '/auth?tab=signup&email=ana%40guest.pt&next=%2Fchat%2Fg1', `the account that keeps the chat is offered with their email: ${g.upgrade}`)
    await p.evaluate(() => { const i = document.querySelector('.lc-chat__input'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, 'I will, thanks'); i.dispatchEvent(new Event('input', { bubbles: true })) })
    await p.evaluate(() => document.querySelector('.lc-chat__send')?.click())
    await wait(500)
    const viaLink = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_send_link').map((c) => c[2]))
    check(viaLink.length === 1 && viaLink[0].p_token === 'tok-1234567890abcdef1234567890abcdef' && viaLink[0].p_body === 'I will, thanks', 'the guest writes through their own link')
    check(!(await p.evaluate(() => window.__calls.some((c) => c[0] === 'rpc' && c[1] === 'chat_send'))), 'never through the signed-in path')
    // No live updates without an account: the page asks every few seconds.
    await p.evaluate(() => window.__chatPush({ id: 'gm9', appointment_id: 'g1', side: 'business', sender_name: 'Miles Farra', body: 'See you tomorrow' }))
    await wait(5600)
    check(/See you tomorrow/.test(await p.evaluate(() => [...document.querySelectorAll('.lc-chat__msg')].pop()?.textContent || '')), 'a new message from the business reaches the guest within seconds')
    // Moving through the link.
    await p.evaluate(() => { const i = document.querySelector('.lc-chat__input'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, 'Can we move it to another day?'); i.dispatchEvent(new Event('input', { bubbles: true })) })
    await p.evaluate(() => document.querySelector('.lc-chat__send')?.click())
    await wait(1500)
    await p.evaluate(() => document.querySelectorAll('.lc-card.is-move .lc-card__time')[0]?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-card.is-move button')].find((b) => /^Move to \d\d:\d\d$/.test(b.textContent.trim()))?.click())
    await wait(600)
    const linkMove = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'reschedule_by_link').map((c) => c[2]))
    check(linkMove.length === 1 && linkMove[0].p_token === 'tok-1234567890abcdef1234567890abcdef', `a guest moves through their link: ${JSON.stringify(linkMove)}`)
    check(p.errors.length === 0, `no page errors for a guest: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/b/short/chat', '&guestchat=1')
    check(/This link has expired/.test(await text(p, '.lc-chat')), 'a wrong link opens nothing and says so')
    await p.close()

    // chat2c: report and block from the chat. The reporter chooses whether Support may read it.
    const pickAndSend = async (pg) => {
        await pg.evaluate(() => document.querySelector('.ui-sheet .ui-chip')?.click())
        await pg.evaluate(() => { const i = document.querySelector('.ui-sheet textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, 'Rude messages in the chat about the booking'); i.dispatchEvent(new Event('input', { bubbles: true })) })
        await pg.evaluate(() => document.querySelector('button[form="lc-sup-report"]')?.click())
        await wait(700)
    }
    p = await open('/chat/p1', '&chat=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await wait(200)
    const items = await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].map((b) => b.textContent.trim()))
    check(JSON.stringify(items) === '["Report a problem","Share my number","Block from booking online"]', `the owner's chat menu: ${JSON.stringify(items)}`)
    await p.keyboard.press('Escape')
    await wait(150)
    check(!(await p.$('.lc-chat__menu')), 'Escape closes the menu')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Report/.test(b.textContent))?.click())
    await wait(400)
    const share = await p.evaluate(() => { const r = [...document.querySelectorAll('.ui-sheet .ui-switchrow')].find((x) => /Let Support read this chat/.test(x.textContent)); return r?.querySelector('[role="switch"]')?.getAttribute('aria-checked') || '' })
    check(share === 'true', 'the report offers to share the chat with Support, on by default')
    await pickAndSend(p)
    const shared = await p.evaluate(() => ({ open: window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'open_ticket').map((c) => c[2]), share: window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_share').map((c) => c[2]) }))
    check(shared.open.length === 1 && shared.open[0].p_appointment === 'p1' && shared.share.length === 1 && shared.share[0].p_ticket === 'st9', `the report opens a ticket on this booking and shares the chat with it: ${JSON.stringify(shared)}`)
    await p.close()

    // Not sharing: the report goes, the chat stays private.
    p = await open('/chat/p1', '&chat=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Report/.test(b.textContent))?.click())
    await wait(400)
    await p.evaluate(() => [...document.querySelectorAll('.ui-sheet .ui-switchrow')].find((x) => /Let Support read/.test(x.textContent))?.querySelector('[role="switch"]')?.click())
    await pickAndSend(p)
    check(!(await p.evaluate(() => window.__calls.some((c) => c[0] === 'rpc' && c[1] === 'chat_share'))), 'with the switch off the chat is not shared')
    await p.close()

    // Block: the existing block, from the chat; afterwards the owner sees why the client is quiet.
    p = await open('/chat/p1', '&chat=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Block/.test(b.textContent))?.click())
    await wait(400)
    check(/Block/.test(await text(p, '.ui-sheet')) && Boolean(await p.$('.ui-sheet .ui-chip')), 'Block opens the usual block, with its reasons')
    await p.close()
    p = await open('/chat/p1', '&chat=1&chatblocked=1')
    check(/You blocked Jameson from booking online, so they can no longer write here/.test(await text(p, '.lc-chat__window')), 'a blocked client is explained to the owner')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    check(!(await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].some((b) => /Block/.test(b.textContent)))), 'and there is nothing left to block')
    await p.close()

    // contact2a: contact details stay out of the chat. The warning shows while typing and Send waits.
    p = await open('/chat/p1', '&chat=1')
    const typeIn = async (pg, s) => {
        await pg.evaluate((v) => { const i = document.querySelector('.lc-chat__input'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })) }, s)
        await wait(150)
        return pg.evaluate(() => ({ guard: document.querySelector('.lc-chat__guard')?.textContent || '', off: document.querySelector('.lc-chat__send')?.getAttribute('aria-disabled') === 'true' }))
    }
    let guard = await typeIn(p, 'Call me on 0803 123 4567')
    check(/can't be sent here/.test(guard.guard) && /Share my number/.test(guard.guard) && guard.off, `a phone number is stopped before sending, and the owner is shown the way to share: ${JSON.stringify(guard)}`)
    guard = await typeIn(p, 'my IG: femtos_barber')
    check(/can't be sent here/.test(guard.guard) && guard.off, 'a handle is stopped too')
    // chatguard1: emails in disguise are stopped while typing too (seen live: "vincent.onu @ gmail.com").
    guard = await typeIn(p, 'My number vincent.onu @ gmail.com lets talk outside LocAppoint pls')
    check(/can't be sent here/.test(guard.guard) && guard.off, `an email with spaces round the @ is stopped: ${JSON.stringify(guard)}`)
    guard = await typeIn(p, 'See you on 25/11/2026 at 10:30, it is N25,000')
    check(!guard.guard && !guard.off, `dates, times and prices go through: ${JSON.stringify(guard)}`)
    await p.keyboard.press('Enter')
    const sentBefore = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_send').length)
    await typeIn(p, 'ana.silva@gmail.com')
    await p.evaluate(() => document.querySelector('.lc-chat__compose')?.requestSubmit())
    await wait(300)
    check((await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_send').length)) === sentBefore, 'an email is never sent, even by pressing Enter')
    // admin1: pressing Send on a held-back message notes that it happened, its kind only, once a minute.
    await p.evaluate(() => document.querySelector('.lc-chat__send')?.click())
    await wait(300)
    const stops = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_contact_stop').map((c) => c[2]))
    check(stops.length === 1 && stops[0].p_kind === 'email' && Object.keys(stops[0]).sort().join(',') === 'p_appointment,p_kind', `a held-back send is noted once, without the words: ${JSON.stringify(stops)}`)
    check((await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_send').length)) === sentBefore, 'and still nothing is sent')

    // The owner shares the business number on purpose: a confirm first, then one note in the chat.
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Share my number/.test(b.textContent))?.click())
    await wait(400)
    const ask = await text(p, '.ui-sheet')
    check(/Share your number with/.test(ask) && /\+351 912 345 678/.test(ask) && /can't be taken back/.test(ask), `sharing asks first and shows the number: ${ask.slice(0, 160)}`)
    await p.evaluate(() => [...document.querySelectorAll('.ui-sheet .ui-btn')].find((b) => /Share number/.test(b.textContent))?.click())
    await wait(500)
    const gave = await p.evaluate(() => ({ calls: window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_share_number').map((c) => c[2]), note: document.querySelector('.lc-chat__number')?.textContent || '', call: Boolean(document.querySelector('.lc-chat__number a[href^="tel:"]')) }))
    check(gave.calls.length === 1 && gave.calls[0].p_appointment === 'p1' && /You shared your number/.test(gave.note) && /\+351 912 345 678/.test(gave.note) && !gave.call, `the share is one call and one note, with no call button to yourself: ${JSON.stringify(gave)}`)
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    check(!(await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].some((b) => /Share my number/.test(b.textContent)))), 'once shared, it is not offered again')
    check(p.errors.length === 0, `no page errors when sharing: ${p.errors.join(' | ')}`)
    await p.close()

    // The client sees the shared number and can call or message it.
    p = await open('/chat/on2', '&onlinebooking=1&numshared=1')
    const seen = await p.evaluate(() => ({ note: document.querySelector('.lc-chat__number')?.textContent || '', tel: document.querySelector('.lc-chat__number a[href^="tel:"]')?.getAttribute('href') || '', wa: document.querySelector('.lc-chat__number a[href*="wa.me"]')?.getAttribute('href') || '' }))
    check(/Femtos Barbearia shared their number/.test(seen.note) && seen.tel === 'tel:+351912345678' && seen.wa === 'https://wa.me/351912345678', `the client gets the number with Call and WhatsApp: ${JSON.stringify(seen)}`)
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.close()

    // contact2b: the client can share their own number too, signed in or as a guest from their link.
    p = await open('/chat/on2', '&onlinebooking=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Share my number/.test(b.textContent))?.click())
    await wait(400)
    const cask = await text(p, '.ui-sheet')
    check(/Share your number with Lawrence\?/.test(cask) && /\+351 911 222 333/.test(cask), `the client is asked first, with their own number: ${cask.slice(0, 120)}`)
    await p.evaluate(() => [...document.querySelectorAll('.ui-sheet .ui-btn')].find((b) => /Share number/.test(b.textContent))?.click())
    await wait(500)
    const cgave = await p.evaluate(() => ({ calls: window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_share_number').map((c) => c[2]), note: document.querySelector('.lc-chat__number')?.textContent || '' }))
    check(cgave.calls.length === 1 && cgave.calls[0].p_appointment === 'on2' && /You shared your number/.test(cgave.note), `the client's share is one call and one note: ${JSON.stringify(cgave)}`)
    await p.close()
    p = await open(`/b/${'t'.repeat(40)}/chat`, '&guestchat=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Share my number/.test(b.textContent))?.click())
    await wait(400)
    await p.evaluate(() => [...document.querySelectorAll('.ui-sheet .ui-btn')].find((b) => /Share number/.test(b.textContent))?.click())
    await wait(500)
    const ggave = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_share_number_link').map((c) => c[2]))
    check(ggave.length === 1 && ggave[0].p_token === 't'.repeat(40), 'a guest shares through their own link')
    check(p.errors.length === 0, `no page errors when a guest shares: ${p.errors.join(' | ')}`)
    await p.close()

    // A guest reports through their link, and shares through it.
    p = await open(`/b/${tok}/chat`, '&guestchat=1')
    await p.evaluate(() => document.querySelector('.lc-chat__more')?.click())
    const guestItems = await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].map((b) => b.textContent.trim()))
    check(JSON.stringify(guestItems) === '["Report a problem","Share my number"]', `a guest can report and share, not block: ${JSON.stringify(guestItems)}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-chat__menu [role="menuitem"]')].find((b) => /Report/.test(b.textContent))?.click())
    await wait(400)
    await pickAndSend(p)
    const guestShare = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'chat_share_link').map((c) => c[2]))
    check(guestShare.length === 1 && guestShare[0].p_token === tok && guestShare[0].p_ticket === 'st9', 'a guest shares through their own link')
    check(p.errors.length === 0, `no page errors when reporting: ${p.errors.join(' | ')}`)
    await p.close()

    // The client opens it from their booking.
    p = await open('/client/appointments?booking=on2', '&onlinebooking=1')
    check(await p.evaluate(() => [...document.querySelectorAll('#booking-on2 .ui-btn')].some((b) => b.textContent.trim() === 'Chat' && b.getAttribute('href') === '/chat/on2')), 'the client\'s booking offers the chat')
    await p.close()
    p = await open('/chat/on2', '&onlinebooking=1', 1280, 800)
    const client = await p.evaluate(() => ({ name: document.querySelector('.lc-chat__name')?.textContent || '', sub: document.querySelector('.lc-chat__sub')?.textContent || '', window: document.querySelector('.lc-chat__window')?.textContent || '' }))
    check(client.name === 'Lawrence Philip' && client.sub === 'Femtos Barbearia' && /Only you and Femtos Barbearia can read it/.test(client.window), `the client sees the person doing it, the business and who reads it: ${JSON.stringify(client)}`)
    check(p.errors.length === 0, `no page errors for the client: ${p.errors.join(' | ')}`)
    await p.close()
}
