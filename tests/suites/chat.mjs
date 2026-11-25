// chat1a: the booking chat. The owner opens it from the booking sheet, the client from their booking;
// it shows the booking, how long it stays open, the messages; sending adds one; a closed chat cannot
// be written to. Who may read it is the database's job (chat1a-verify.sql); this checks the page.

export default async ({ browser, url, check }) => {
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
    p = await open('/portal?booking=p1')
    check(!(await p.evaluate(() => [...document.querySelectorAll('.biz-bks__tile')].some((a) => a.textContent.trim() === 'Chat'))), 'a booking without a client account has no chat')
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
    check(!(await p.$('.lc-chat__input')) && /Closed\. Messages are kept for 90 days, then deleted\./.test(await text(p, '.lc-chat__closed')), 'a closed chat cannot be written to and says what happens to it')
    check(/write to us from the booking/.test(await text(p, '.lc-chat__window')), 'and points to the booking for anything else')
    await p.close()

    // Someone else's booking.
    p = await open('/chat/nope', '&chat=1')
    check(/another booking/.test(await text(p, '.lc-chat')), 'a chat that is not yours says so')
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
