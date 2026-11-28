// Reliability and the Reliable badge: the owner's card in Insights, what clients see on the page, in
// search and in "What do you need?", and the admin list with excuses and badge removal.

export default async ({ browser, url, check }) => {
    const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, extra = '', vw = 1272, vh = 900) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(800)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() || '', sel)
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const click = (p, sel, label) => p.evaluate((s, l) => { const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim().startsWith(l)); el?.click(); return Boolean(el) }, sel, label)

    // Insights: the score, its parts, what cost points and the badge checks
    let p = await open('/portal/insights')
    await p.waitForFunction(() => document.querySelector('.lc-rel'), { timeout: 5000 }).catch(() => {})
    check((await rpcs(p, 'my_reliability')).some((a) => a.p_business === 'b1'), 'Insights asks for the reliability of this business')
    check((await text(p, '.lc-rel-score__value')) === '96', 'the score shows')
    check(/Reliable/.test(await text(p, '.lc-rel-status')) && /Clients see/.test(await text(p, '.lc-rel-sees')) && /Keeps 98% of bookings/.test(await text(p, '.lc-rel-sees')), 'it says the badge is held and what clients see')
    check((await p.evaluate(() => document.querySelectorAll('.lc-rel-part').length)) === 4, 'four parts, each with its points')
    check(/You cancelled/.test(await text(p, '.lc-rel-items')) && /waited 19 hours/.test(await text(p, '.lc-rel-items')), 'what cost points, in plain words')
    check((await p.evaluate(() => document.querySelectorAll('.lc-rel-checks li.is-ok').length)) === 6, 'every badge check is ticked')
    check((await p.evaluate(() => document.querySelectorAll('.lc-rel-trend__col').length)) === 8, 'weeks of history')
    check(await p.evaluate(() => {
        const hero = document.querySelector('.lc-ins-hero__value')
        const score = document.querySelector('.lc-rel-score__value')
        return !hero || !score || parseFloat(getComputedStyle(score).fontSize) < parseFloat(getComputedStyle(hero).fontSize)
    }), 'the score is quieter than what was earned')
    check(p.errors.length === 0, `insights errors ${p.errors}`)
    await p.close()

    p = await open('/portal/insights', '&rel=risk', 390, 844)
    await p.waitForFunction(() => document.querySelector('.lc-rel'), { timeout: 5000 }).catch(() => {})
    check(/at risk/.test(await text(p, '.lc-rel-status')), 'under 85 the owner is told the badge is at risk, with the date')
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the card fits a phone')
    await p.close()

    p = await open('/portal/insights', '&rel=new', 390, 844)
    await p.waitForFunction(() => document.querySelector('.lc-rel'), { timeout: 5000 }).catch(() => {})
    check(/New on LocAppoint/.test(await text(p, '.lc-rel-new')) && /6 of 10/.test(await text(p, '.lc-rel-new')), 'under 10 bookings: new, with the count to go')
    check(!(await p.$('.lc-rel-score__value')), 'and no score yet')
    await p.close()

    // Clients: the badge and the kept line on the page, never the number
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1', 390, 844)
    await p.waitForFunction(() => document.querySelector('.lc-pub .lc-trust'), { timeout: 5000 }).catch(() => {})
    check(/Reliable/.test(await text(p, '.lc-pub .lc-trust-badge:not(.is-gold)')) && /Keeps 98% of bookings/.test(await text(p, '.lc-pub .lc-trust')), 'the page shows Reliable and keeps 98% of bookings')
    check(!/96/.test(await text(p, '.lc-pub__id')), 'clients never see the score')
    check(p.errors.length === 0, `page errors ${p.errors}`)
    await p.close()

    p = await open('/client/search', '', 390, 844)
    await p.waitForFunction(() => document.querySelector('.lc-cl-result'), { timeout: 5000 }).catch(() => {})
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-cl-result')].some((r) => /Femtos/.test(r.textContent) && r.querySelector('.lc-trust-badge') && /Keeps 98%/.test(r.textContent))), 'search results carry the badge')
    await p.close()

    p = await open('/client', '&nobiz=1', 390, 844)
    await p.type('.lc-eng__what input', 'haircut')
    await p.evaluate(() => document.querySelector('.lc-eng__form').requestSubmit())
    await wait(700)
    const first = await p.evaluate(() => { const o = document.querySelector('.lc-eng__opt'); return { badge: Boolean(o?.querySelector('.lc-trust-badge')), why: o?.querySelector('.lc-eng__why')?.textContent || '' } })
    check(first.badge && /Keeps 98% of bookings/.test(first.why), `"What do you need?" shows the badge and why: ${first.why}`)
    await p.close()

    // Admin (adminfix2): a list with a panel. Score rings, the badge in a word, where the points went.
    p = await open('/admin-shell/reliability', '&guest=1&relmore=1', 1440, 900)
    const list = await p.evaluate(() => [...document.querySelectorAll('.al-table--rel tbody tr')].map((r) => ({ text: r.textContent, rings: r.querySelectorAll('.rl-ring').length, parts: r.querySelectorAll('.rl-parts i').length, lost: r.querySelectorAll('.rl-parts i.is-lost').length })))
    check(list.length === 4 && list.every((r) => r.rings === 1 && r.parts === 4), 'every business has a score ring and its four parts')
    check(/Trimline/.test(list[0].text) && /At risk/.test(list[0].text) && /under 85/.test(list[0].text), `at risk says so: ${list[0].text}`)
    check(/Corte Fino/.test(list[1].text) && /Removed/.test(list[1].text), 'a removed badge says so')
    check(/Femtos/.test(list[2].text) && /96/.test(list[2].text) && /Reliable/.test(list[2].text) && list[2].lost === 2, 'the score, the badge and the two parts that lost points')
    check(/Nove Unhas/.test(list[3].text) && /4 of 10/.test(list[3].text) && /New/.test(list[3].text) && list[3].lost === 0, `under 10 bookings shows how far to go: ${list[3].text}`)
    await p.evaluate(() => [...document.querySelectorAll('.al-table--rel tbody tr')][2].click()); await wait(600)
    const pan = await p.evaluate(() => ({
        head: document.querySelector('.al-panel__band')?.textContent || '',
        start: document.querySelector('.al-panel__body')?.textContent || '',
        ok: document.querySelectorAll('.rl-checks li.is-ok svg').length,
        items: [...document.querySelectorAll('.rl-items:not(.is-excused) li')].map((l) => l.textContent),
        excused: document.querySelector('.rl-items.is-excused')?.textContent || '',
        remove: [...document.querySelectorAll('.rl-badge .ui-btn--dense')].map((b) => b.textContent),
    }))
    check(/Femtos Barbearia/.test(pan.head) && /Reliable/.test(pan.head), 'the panel names the business and where it stands')
    check(/starts with all 100/.test(pan.start), 'the panel explains the starting allowance')
    check(pan.ok === 6, 'badge checks are ticks')
    check(/Cancelled by the business/.test(pan.items[0]) && /\u22123\.3/.test(pan.items[0]), `what counted, said about the business: ${pan.items[0]}`)
    check(/Hospital stay/.test(pan.excused), 'excused cancellations show with the reason')
    check(pan.remove.join() === 'Remove the badge', 'a held badge can be removed')
    await p.evaluate(() => [...document.querySelectorAll('.rl-items .ui-btn--dense')].find((b) => /Excuse it/.test(b.textContent))?.click()); await wait()
    await p.type('.rl-items textarea', 'Hospital stay, letter seen in ticket 1042')
    await p.evaluate(() => [...document.querySelectorAll('.rl-items .ui-btn--dense.ui-btn--primary')].find((b) => /Excuse it/.test(b.textContent))?.click()); await wait(500)
    check((await rpcs(p, 'admin_excuse_cancellation')).some((a) => a.p_appointment === 'p1' && /Hospital/.test(a.p_note)), 'staff excuse a cancellation with a reason')
    await p.evaluate(() => [...document.querySelectorAll('.rl-badge .ui-btn--dense')].find((b) => /Remove the badge/.test(b.textContent))?.click()); await wait()
    check(await p.evaluate(() => document.querySelector('.rl-badge .ui-btn--dense.ui-btn--destructive:disabled') !== null), 'removing needs a reason first')
    await p.type('.rl-badge textarea', 'Charging clients outside LocAppoint')
    await p.evaluate(() => [...document.querySelectorAll('.rl-badge .ui-btn--dense.ui-btn--destructive')].find((b) => /Remove the badge/.test(b.textContent))?.click()); await wait(500)
    check((await rpcs(p, 'admin_badge')).some((a) => a.p_action === 'remove' && a.p_business === 'b1' && /Charging/.test(a.p_note)), 'staff remove the badge with a note the owner reads')
    // A business with no badge has nothing to remove; a removed one can be restored.
    await p.keyboard.press('Escape'); await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('.al-table--rel tbody tr')][3].click()); await wait(600)
    const nw = await p.evaluate(() => ({ btns: document.querySelectorAll('.rl-badge .ui-btn--dense').length, text: document.querySelector('.rl-badge')?.textContent || '', score: document.querySelector('.rl-score')?.textContent || '', no: document.querySelectorAll('.rl-checks li.is-no').length }))
    check(nw.btns === 0 && /comes on its own/.test(nw.text) && /Under 10 bookings/.test(nw.score) && nw.no === 2, `a business without the badge has nothing to remove: ${nw.text}`)
    await p.evaluate(() => [...document.querySelectorAll('.al-table--rel tbody tr')][1].click()); await wait(600)
    check(await p.evaluate(() => [...document.querySelectorAll('.rl-badge .ui-btn--dense')].map((b) => b.textContent).join() === 'Restore the badge' && /Charging clients/.test(document.querySelector('.rl-badge')?.textContent || '')), 'a removed badge shows why and can be restored')
    check(p.errors.length === 0, `admin errors ${p.errors}`)
    await p.close()

    // At 1280 x 551 with the panel open, nothing is cut on the right.
    p = await open('/admin-shell/reliability', '&guest=1&relmore=1&rel=b1', 1280, 551)
    check(await p.evaluate(() => { const card = document.querySelector('.al-card').getBoundingClientRect(); return [...document.querySelectorAll('.al-table--rel th')].filter((t) => t.offsetParent).every((t) => t.getBoundingClientRect().right <= card.right + 1) && document.documentElement.scrollWidth <= innerWidth }), 'the list fits beside the panel at 1280')
    await p.close()
}
