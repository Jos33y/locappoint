// Blocks with reasons: the owner blocks from a booking, sees the list in Clients, LocAppoint reviews
// in admin, a blocked client sees a neutral line with a way to tell us, and the written policies.

export default async ({ browser, url, check }) => {
    const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, extra = '', vw = 1272, vh = 900) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(700)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel)
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const click = (p, sel, label) => p.evaluate((s, l) => { const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim().startsWith(l)); el?.click(); return Boolean(el) }, sel, label)

    // The owner blocks from a booking, with a reason
    let p = await open('/portal?booking=p1', '&phoned=1')
    await p.waitForFunction(() => document.querySelector('.ui-sheet'), { timeout: 5000 }).catch(() => {})
    check(await click(p, '.ui-sheet .biz-bks__row', 'Block from booking online'), 'the booking sheet offers to block the client')
    await wait()
    check(/Block Jameson\?/.test(await text(p, '.ui-sheet')) && /LocAppoint reviews every block/.test(await text(p, '.ui-sheet')), 'the block sheet says what happens and that we review it')
    await click(p, '.ui-sheet .ui-btn', 'Block from booking online'); await wait()
    check(/Pick the reason/.test(await text(p, '.ui-sheet')) && (await rpcs(p, 'block_client')).length === 0, 'no block without a reason')
    await click(p, '.ui-sheet .ui-chip', 'Repeated no-shows')
    await click(p, '.ui-sheet .ui-btn', 'Block from booking online'); await wait(500)
    check((await rpcs(p, 'block_client')).some((a) => a.p_appointment === 'p1' && a.p_reason === 'no_shows'), 'the block is sent with the booking and the reason')
    check(/Client blocked/.test(await text(p, '.ui-sheet')), 'the sheet confirms it')
    check(p.errors.length === 0, `block errors ${p.errors}`)
    await p.close()

    // Clients: blocked clients in one place, with the review state, and unblock
    p = await open('/portal/clients')
    check(/1 client blocked from booking online/.test(await text(p, '.lc-cbk-line')), 'Clients says how many are blocked')
    await click(p, '.lc-cbk-line', '1 client'); await wait()
    check(/Rui Costa/.test(await text(p, '.ui-sheet')) && /LocAppoint is reviewing/.test(await text(p, '.ui-sheet')), 'the list shows who, why and the review')
    await click(p, '.ui-sheet .ui-btn', 'Unblock'); await wait(500)
    check((await rpcs(p, 'unblock_client')).some((a) => a.p_block === 'bk1'), 'the owner can unblock')
    await p.close()

    // Admin: review with the client's record and the over-blocking flag
    p = await open('/admin-view/blocks', '&guest=1&blk=bk1')
    const brow = await text(p, '.al-table--blk tbody tr')
    check(/Rui Costa/.test(brow) && /Femtos Barbearia/.test(brow) && /Repeated no-shows/.test(brow) && /blocks a lot/.test(brow), `admin sees the block, its reason and the flag: ${brow}`)
    check(/blocks a lot/.test(await text(p, '.al-panel .al-flag')), 'a business that blocks a lot is flagged in the panel')
    await click(p, '.al-panel__foot .ui-btn--dense', 'Lift the block'); await wait(400)
    check((await rpcs(p, 'admin_review_block')).length === 1, 'lifting is sent to the server, which asks for the note')
    await click(p, '.al-panel__foot .ui-btn--dense', 'Keep it'); await wait(400)
    check((await rpcs(p, 'admin_review_block')).some((a) => a.p_decision === 'kept' && a.p_block === 'bk1'), 'staff keep a block')
    check(p.errors.length === 0, `admin blocks errors ${p.errors}`)
    await p.close()

    // A blocked guest: a neutral line, never "blocked", and a way to tell us
    // Tomorrow in Lisbon, or the day after when tomorrow is Sunday (the test business is closed then).
    // The weekday is read in Lisbon too: in UTC, the hour after midnight in Lisbon is still the day before.
    const lisbon = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(d)
    const weekday = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', weekday: 'short' }).format(d)
    const next = new Date(Date.now() + 86400000)
    const key = lisbon(weekday(next) === 'Sun' ? new Date(Date.now() + 2 * 86400000) : next)
    p = await open(`/femtos-barbearia?book=s1.${key}.1000`, '&guest=1&nobiz=1&blockedme=1', 390, 844)
    await p.waitForFunction(() => /Check and confirm/.test(document.body.textContent), { timeout: 8000 }).catch(() => {})
    const inputs = await p.$$('.lc-bk-details input')
    if (inputs[0]) await inputs[0].type('Rui Costa')
    const email = await p.$('.lc-bk-details input[type=email]')
    if (email) await email.type('rui@x.pt')
    const phone = await p.$('.lc-bk-details input[type=tel]')
    if (phone) await phone.type('912000111')
    await wait(300)
    await click(p, '.ui-btn', 'Confirm booking'); await wait(900)
    const notice = await text(p, '.ui-popalert')
    check(/not taking online bookings from you/.test(notice) && !/blocked/i.test(notice), `the client sees a neutral line: ${notice}`)
    // sheetalert1: the refusal rises above the button just pressed, in view, red, and stays.
    const popped = await p.evaluate(() => {
        const a = document.querySelector('.ui-popalert')
        const b = a?.getBoundingClientRect()
        const btn = [...document.querySelectorAll('.ui-sheet__foot .ui-btn')].pop()?.getBoundingClientRect()
        return { seen: Boolean(b && b.top >= 0 && b.bottom <= innerHeight), above: Boolean(b && btn && b.bottom <= btn.top), red: a?.classList.contains('is-danger'), role: a?.getAttribute('role'), inBody: Boolean(document.querySelector('.ui-sheet__body .ui-popalert')) }
    })
    check(popped.seen && popped.above && popped.red && popped.role === 'alert' && !popped.inBody, `a refusal pops up just above Confirm, in view: ${JSON.stringify(popped)}`)
    check(await p.evaluate(() => Boolean([...document.querySelectorAll('.ui-popalert a.ui-popalert__act')].find((a) => /Tell LocAppoint/.test(a.textContent) && a.href.startsWith('mailto:hello@locappoint.com')))), 'a guest can tell us by email')
    await p.close()

    // sheetalert1: fields to fix are summed up above Confirm; the first is brought into view with the
    // cursor in it; Show me does it again; editing clears the pop-up.
    p = await open(`/femtos-barbearia?book=s1.${key}.1000`, '&guest=1&nobiz=1', 390, 640)
    await p.waitForFunction(() => /Check and confirm/.test(document.body.textContent), { timeout: 8000 }).catch(() => {})
    await p.evaluate(() => { document.querySelector('.ui-sheet__body').scrollTop = 0 })
    await click(p, '.ui-btn', 'Confirm booking'); await wait(800)
    const fix = await p.evaluate(() => {
        const a = document.querySelector('.ui-popalert')
        const f = document.activeElement
        const b = f?.getBoundingClientRect()
        return { title: a?.querySelector('.ui-popalert__title')?.textContent || '', act: a?.querySelector('.ui-popalert__act')?.textContent || '', amber: a?.classList.contains('is-warning'), focused: f?.getAttribute('aria-invalid') === 'true', seen: Boolean(b && b.top >= 0 && b.bottom <= innerHeight) }
    })
    check(/^3 things to fix: your name, your email and your phone$/.test(fix.title) && fix.act === 'Show me' && fix.amber && fix.focused && fix.seen, `empty fields are summed up and the first is in view with the cursor in it: ${JSON.stringify(fix)}`)
    const clear = await p.evaluate(() => {
        const body = document.querySelector('.ui-sheet__body')
        body.scrollTop = body.scrollHeight
        const last = [...document.querySelectorAll('.ui-sheet [aria-invalid="true"]')].pop()?.getBoundingClientRect()
        const pop = document.querySelector('.ui-popalert')?.getBoundingClientRect()
        return { last: last && Math.round(last.bottom), pop: pop && Math.round(pop.top) }
    })
    check(clear.last && clear.pop && clear.last <= clear.pop, `scrolled down, the last field to fix sits above the pop-up, never under it: ${JSON.stringify(clear)}`)
    await p.evaluate(() => { document.querySelector('.ui-sheet__body').scrollTop = 0; document.activeElement?.blur() })
    await click(p, '.ui-popalert__act', 'Show me'); await wait(700)
    check(await p.evaluate(() => document.activeElement?.getAttribute('aria-invalid') === 'true'), 'Show me goes back to the first field to fix')
    await p.keyboard.type('Rui')
    await wait(300)
    check(!(await p.$('.ui-popalert')), 'typing in it clears the pop-up')
    await p.close()

    // A fourth free first call: red, with the way out (another service) as the action.
    p = await open(`/femtos-barbearia?book=s1.${key}.1000`, '&guest=1&nobiz=1&bookerr=free3', 390, 844)
    await p.waitForFunction(() => /Check and confirm/.test(document.body.textContent), { timeout: 8000 }).catch(() => {})
    const fields = await p.$$('.lc-bk-details input')
    if (fields[0]) await fields[0].type('Rui Costa')
    await (await p.$('.lc-bk-details input[type=email]'))?.type('rui@x.pt')
    await (await p.$('.lc-bk-details input[type=tel]'))?.type('912000111')
    await click(p, '.ui-btn', 'Confirm booking'); await wait(900)
    const free = await p.evaluate(() => ({ text: document.querySelector('.ui-popalert')?.textContent || '', red: document.querySelector('.ui-popalert')?.classList.contains('is-danger') }))
    check(/already had 3 free first calls/.test(free.text) && /Pick another service/.test(free.text) && free.red, `the free-call limit says so, with another service as the way out: ${JSON.stringify(free)}`)
    await click(p, '.ui-popalert__close', '')
    await wait(200)
    check(!(await p.$('.ui-popalert')), 'and it can be put away')
    await p.close()

    // The written policies
    p = await open('/legal/policies', '&guest=1')
    const body = await p.evaluate(() => document.body.textContent)
    check(/24 hours before/.test(body) && /half of the price/.test(body) && /48 hours after the visit/.test(body) && /way the money came/.test(body) && /reviews every block/.test(body), 'the policies say the rules in plain words')
    check(/Blocks/.test(body) && /Reviews/.test(body) && /Refunds/.test(body), 'every topic has its section')
    check(p.errors.length === 0, `policies errors ${p.errors}`)
    await p.close()
}
