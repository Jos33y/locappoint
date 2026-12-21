// pick1: a picker's list is always whole and on top. It used to open inside its card, so cards that
// clip their edges cut it off, and when it opened upwards the sticky header covered it.

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (route, vw = 1280, vh = 800) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}`, { waitUntil: 'networkidle0' })
        await wait(900)
        return page
    }
    // Is the list inside the window, and is it what you see at its corners and middle (nothing over it)?
    const seen = (p) => p.evaluate(() => {
        const pop = document.querySelector('.ui-picker-pop')
        if (!pop) return { open: false }
        const r = pop.getBoundingClientRect()
        const points = [[r.left + 12, r.top + 12], [r.right - 12, r.top + 12], [r.left + 12, r.bottom - 12], [r.right - 12, r.bottom - 12], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]]
        return {
            open: true,
            inside: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= document.documentElement.clientWidth,
            onTop: points.every(([x, y]) => pop.contains(document.elementFromPoint(x, y))),
            onBody: pop.parentElement === document.body,
            rows: pop.querySelectorAll('[role="option"]').length,
        }
    })

    // p17: Home has no empty ticket above the search now, so a shorter window keeps room to scroll.
    const p = await open('/client', 1280, 460)
    await p.evaluate(() => document.querySelector('.lc-eng__more:not(.is-open)')?.click())
    await wait(300)
    const triggers = await p.$$('#lc-eng-options .ui-picker-trigger')
    check(triggers.length >= 3, `the search has its pickers: ${triggers.length}`)

    // Near the bottom of the window: there is more room above, so it opens up, clear of the header.
    await p.evaluate(() => { const t = document.querySelector('#lc-eng-options .ui-picker-trigger'); window.scrollBy(0, t.getBoundingClientRect().bottom - window.innerHeight + 60) })
    await wait(200)
    await triggers[0].click()
    await wait(300)
    let s = await seen(p)
    check(s.open && s.onBody && s.rows > 0, `the list opens on the page itself: ${JSON.stringify(s)}`)
    check(s.inside && s.onTop, `near the bottom the list is whole and nothing covers it: ${JSON.stringify(s)}`)

    // It follows its trigger when the page scrolls, and closes once the trigger has left the screen.
    const before = await p.evaluate(() => document.querySelector('.ui-picker-pop').getBoundingClientRect().top)
    await p.evaluate(() => window.scrollBy(0, -40))
    await wait(200)
    const after = await p.evaluate(() => document.querySelector('.ui-picker-pop')?.getBoundingClientRect().top)
    check(Math.round(after - before) === 40, `the list moves with the page: ${before} to ${after}`)
    await p.evaluate(() => { document.body.style.paddingBottom = '2000px'; window.scrollBy(0, 1500) })
    await wait(250)
    const t0 = await p.evaluate(() => document.querySelector('#lc-eng-options .ui-picker-trigger').getBoundingClientRect().bottom)
    check(t0 < 0 && !(await p.$('.ui-picker-pop')), `the list closes when its trigger leaves the screen: ${t0}`)
    await p.evaluate(() => { document.body.style.paddingBottom = ''; window.scrollTo(0, 0) })

    // A click in the list chooses; a click outside closes; Escape closes. Start from closed: in a short
    // window the trigger may still be on screen after the scroll above, so its list stays open.
    if (await p.$('.ui-picker-pop')) { await p.keyboard.press('Escape'); await wait(200) }
    await p.evaluate(() => document.querySelector('#lc-eng-options .ui-picker-trigger').scrollIntoView({ block: 'center' }))
    await wait(200)
    await triggers[0].click()
    await wait(300)
    s = await seen(p)
    check(s.open && s.inside && s.onTop, `in the middle of the page the list is whole: ${JSON.stringify(s)}`)
    const label = await p.evaluate(() => { const o = [...document.querySelectorAll('.ui-picker-pop [role="option"]')].find((x) => x.getAttribute('aria-selected') !== 'true'); o?.click(); return o?.querySelector('.ui-picker-optlabel')?.textContent.trim() || '' })
    await wait(250)
    const shown = await p.evaluate(() => document.querySelector('#lc-eng-options .ui-picker-trigger .ui-picker-value')?.textContent.trim())
    check(Boolean(label) && shown === label && !(await p.$('.ui-picker-pop')), `choosing in the list sets the value and closes: ${label} / ${shown}`)
    await triggers[0].click()
    await wait(250)
    await p.mouse.click(5, 400)
    await wait(200)
    check(!(await p.$('.ui-picker-pop')), 'a click outside closes the list')
    await triggers[0].click()
    await wait(250)
    check(await p.evaluate(() => Boolean(document.querySelector('.ui-picker-pop')?.contains(document.activeElement))), 'opening moves the keyboard into the list')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Escape')
    await wait(200)
    check(!(await p.$('.ui-picker-pop')), 'Escape closes the list')
    check(await p.evaluate(() => document.activeElement?.classList.contains('ui-picker-trigger')), 'and the keyboard goes back to the picker')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // At the right edge of the window (the country switch in the header) it stays on screen.
    const h = await open('/client')
    const sw = await h.$('.lc-country .ui-picker-trigger, .lc-city .ui-picker-trigger')
    if (sw) {
        await sw.click()
        await wait(300)
        s = await seen(h)
        check(s.open && s.inside && s.onTop, `the header switch's list stays on screen: ${JSON.stringify(s)}`)
    }
    await h.close()

    // scroll1: on a phone the list opens in a sheet; a swipe on the list scrolls it to the last choice.
    for (const [w, h2] of [[390, 844], [320, 640]]) {
        const m = await browser.newPage()
        await m.setViewport({ width: w, height: h2, isMobile: true, hasTouch: true })
        await m.goto(`${url}/?path=${encodeURIComponent('/client')}&nobiz=1`, { waitUntil: 'networkidle0' })
        await wait(900)
        await m.evaluate(() => document.querySelector('.lc-eng__more')?.click())
        await wait(300)
        for (const index of [2, 3]) {
            await m.evaluate((i) => { const t = [...document.querySelectorAll('#lc-eng-options .ui-picker-trigger')][i]; t.scrollIntoView({ block: 'center' }); t.click() }, index)
            await wait(600)
            const y = await m.evaluate(() => { const r = document.querySelector('.ui-sheet__body').getBoundingClientRect(); return Math.round(r.top + r.height * 0.7) })
            await m.touchscreen.touchStart(w / 2, y)
            for (let i = 1; i <= 12; i++) { await m.touchscreen.touchMove(w / 2, y - i * 40); await wait(16) }
            await m.touchscreen.touchEnd()
            await wait(500)
            const r = await m.evaluate(() => {
                const body = document.querySelector('.ui-sheet__body')
                const last = [...document.querySelectorAll('.ui-picker-list [role=option]')].pop()?.getBoundingClientRect()
                return { moved: body.scrollTop > 0, room: body.scrollHeight > body.clientHeight, lastSeen: Boolean(last && last.bottom <= body.getBoundingClientRect().bottom + 1) }
            })
            check(!r.room || (r.moved && r.lastSeen), `at ${w}, the ${index === 2 ? 'When' : 'What time'} sheet scrolls to its last choice with a swipe: ${JSON.stringify(r)}`)
            await m.evaluate(() => [...document.querySelectorAll('.ui-picker-list [role=option]')].pop()?.click())
            await wait(400)
            check(!(await m.$('.ui-sheet')), `at ${w}, picking the last ${index === 2 ? 'day' : 'time'} closes the sheet`)
        }
        await m.close()
    }
}
