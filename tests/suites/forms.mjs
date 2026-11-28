// clean3a: one button system, every small control a 44px tap on touch (real hit test), Setup says when it
// has no service, landmarks never stand in for an area, the phone copy follows the contact rules, one
// password minimum, sized images, no looping save dot, strips that fade where they hold more.

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 390, vh = 844, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(800)
        return page
    }
    const clickText = (p, sel, re) => p.evaluate((sel, src) => {
        const el = [...document.querySelectorAll(sel)].find((e) => new RegExp(src).test(e.textContent))
        el?.click()
        return Boolean(el)
    }, sel, re.source)
    // The tap a finger gets: how far up, down, left and right of the control's centre still lands on it.
    const taps = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((el) => {
        el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
        const r = el.getBoundingClientRect()
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        const on = (x, y) => { const h = document.elementFromPoint(x, y); return Boolean(h && (h === el || el.contains(h))) }
        const reach = (dx, dy) => { let n = 0; while (n < 40 && on(cx + dx * (n + 1), cy + dy * (n + 1))) n += 1; return n }
        return { label: (el.textContent || el.getAttribute('aria-label') || el.className).trim().slice(0, 30), h: reach(0, -1) + reach(0, 1) + 1, w: reach(-1, 0) + reach(1, 0) + 1 }
    }), sel)
    const small = (list) => list.filter((t) => t.h < 44 || t.w < 44).map((t) => `${t.label} ${t.w}x${t.h}`)
    const OLD = /(^|\s)(btn|btn--[a-z-]+|al-btn|ad-btn|ap-btn|auth-submit|loca-app-header__btn(--[a-z]+)?)(\s|$)/

    // One button system: no old class in the markup, no old rule in the styles.
    for (const [path, extra, vw] of [['/portal', '&fresh=1', 1280], ['/portal/calendar', '', 1280], ['/auth', '&guest=1', 1280], ['/forgot-password', '&guest=1', 390], ['/explore', '', 1280], ['/explore', '', 390], ['/admin-shell/bookings', '&guest=1', 1280], ['/admin-shell/support', '&guest=1', 1280], ['/admin-shell/overview', '&guest=1', 1280], ['/admin-shell/reliability', '&guest=1', 1280]]) {
        const p = await open(path, vw, 900, extra)
        const found = await p.evaluate((src) => {
            const re = new RegExp(src)
            const els = [...document.querySelectorAll('[class]')].filter((e) => re.test(e.getAttribute('class'))).map((e) => e.getAttribute('class'))
            const rules = []
            for (const sheet of document.styleSheets) {
                let list = []
                try { list = [...sheet.cssRules] } catch { /* noop */ }
                const walk = (rs) => rs.forEach((r) => { if (r.cssRules) walk([...r.cssRules]); if (r.selectorText && /(^|[\s,>+~(])\.(btn|al-btn|ad-btn|ap-btn|auth-submit)([\s.:,[)]|--|$)/.test(r.selectorText)) rules.push(r.selectorText) })
                walk(list)
            }
            return { els, rules }
        }, OLD.source)
        check(found.els.length === 0, `${path} ${vw}: no old button class (${found.els.slice(0, 3).join(' | ')})`)
        check(found.rules.length === 0, `${path} ${vw}: no old button rule (${found.rules.slice(0, 3).join(' | ')})`)
        check(p.errors.length === 0, `${path} ${vw}: no page errors (${p.errors[0] || ''})`)
        await p.close()
    }

    // Admin keeps its look on the one system: 32px, a 6px corner, 13px words.
    let p = await open('/admin-shell/support', 1280, 900, '&guest=1')
    const dense = await p.evaluate(() => [...document.querySelectorAll('.ui-btn--dense')].filter((b) => b.offsetParent).map((b) => { const cs = getComputedStyle(b); return [Math.round(b.getBoundingClientRect().height), cs.borderTopLeftRadius, cs.fontSize] }))
    check(dense.length > 0 && dense.every(([h, r, f]) => h === 32 && r === '6px' && f === '13px'), `admin buttons are the dense size: ${JSON.stringify(dense.slice(0, 3))}`)
    await p.close()

    // Owner screens: the merged buttons are the Button component.
    p = await open('/portal', 390, 844, '&fresh=1')
    const fresh = await p.evaluate(() => [...document.querySelectorAll('.biz-first__more .ui-btn, .biz-share__actions .ui-btn')].map((b) => b.className))
    check(fresh.length >= 3 && fresh.some((c) => /ui-btn--quiet/.test(c)), `Today's first-day buttons are ui-btn, Add it is quiet: ${fresh.length}`)
    await p.close()
    p = await open('/portal/calendar', 390)
    const today = await taps(p, '.biz-datenav__today')
    check(today.length === 1 && Math.round(await p.evaluate(() => document.querySelector('.biz-datenav__today').getBoundingClientRect().height)) >= 44, `Calendar's Today stands 44 on touch, like the arrows beside it: ${JSON.stringify(today)}`)
    await p.close()

    // Touch: every control from the clean3 list takes a 44px tap.
    const touch = [
        ['/auth', '&guest=1', 390, '.auth-tab, .auth-field__aux, .auth-switch__link, .auth-mobile-top__brand, .auth-form-panel__terms a'],
        ['/forgot-password', '&guest=1', 320, '.auth-switch__link, .auth-mobile-top__brand'],
        ['/explore', '', 390, '.loca-app-header__brand, .ui-chip'],
        ['/explore', '', 320, '.loca-app-header__brand, .loca-app-header__menu-btn'],
        ['/contact', '&guest=1', 390, 'a.lc-talk__wayvalue'],
        ['/portal/settings', '', 390, '.lc-sys-push__get'],
        ['/portal/reviews', '', 390, '.lc-bizrv__link'],
        ['/portal/support', '', 390, '.biz-page__sub a'],
        ['/client/support', '', 390, '.lc-sup-desk__hours a'],
        ['/legal/delete-account', '&guest=1', 390, '.legal__toc-list a'],
        ['/team/tok1', '&guest=1', 390, '.lc-tj__foot'],
        ['/portal/page', '', 390, '.ui-switch'],
    ]
    for (const [path, extra, vw, sel] of touch) {
        p = await open(path, vw, 844, extra)
        const list = await taps(p, sel)
        check(list.length > 0 && small(list).length === 0, `${path} ${vw}: ${sel} take 44 on touch (${small(list).join(', ') || list.length})`)
        await p.close()
    }
    p = await open('/portal/calendar', 390)
    await p.evaluate(() => document.querySelector('.biz-fab')?.click()); await wait(700)
    let list = await taps(p, '.ui-sheet .biz-textbtn')
    check(list.length > 0 && small(list).length === 0, `new booking text buttons take 44 on touch (${small(list).join(', ')})`)
    // F15: a strip with more than it shows fades at that edge.
    const fade = await p.evaluate(() => [...document.querySelectorAll('.ui-sheet .biz-days, .ui-sheet .biz-slotrow')].some((s) => s.scrollWidth > s.clientWidth + 1 && s.classList.contains('is-more-end')))
    check(fade, 'new booking: a day or time strip that holds more fades at its edge')
    await p.close()
    p = await open('/portal/hours', 320, 640)
    const days = await taps(p, '.biz-sched__day')
    check(days.length > 0 && days.every((d) => d.w >= 36 && d.h >= 36), `hours days at 320 take their whole column (D9): ${days.slice(0, 2).map((d) => `${d.w}x${d.h}`)}`)
    await p.close()

    // F1: Continue with no service says so, above Continue, and Add a service opens one.
    p = await open('/portal/setup', 390, 844, '&setup=1&noservices=1')
    await p.evaluate(() => document.querySelector('.lc-setup__foot button[type=submit]')?.click()); await wait(400)
    const empty = await p.evaluate(() => {
        const pop = document.querySelector('.lc-setup__foot .ui-popalert')
        const go = document.querySelector('.lc-setup__foot button[type=submit]')
        return { title: pop?.textContent || '', above: pop && go ? pop.getBoundingClientRect().bottom <= go.getBoundingClientRect().top : false, amber: pop?.classList.contains('is-warning') }
    })
    check(/Add at least one service\./.test(empty.title) && empty.above && empty.amber, `no service: an amber pop-up above Continue says so: ${JSON.stringify(empty)}`)
    await clickText(p, '.ui-popalert__act', /Add a service/); await wait(400)
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-svc input'))), 'Add a service opens a service to fill in')
    check(await p.evaluate(() => !document.querySelector('.lc-setup__foot .ui-ring')), 'D11: no ring beside Continue')
    await p.close()

    // F3: the phone copy follows the contact rules.
    p = await open('/portal/setup', 390, 844, '&newowner=1')
    await clickText(p, 'button', /Let's start/); await wait(400)
    await p.evaluate(() => document.querySelector('.lc-setup__foot button[type=submit]')?.click()); await wait(400)
    const s1 = await p.evaluate(() => document.body.innerText)
    check(/Enter a number we can reach you on/.test(s1) && !/clients can call/.test(s1), 'Setup phone error: a number we can reach you on')
    check(/Set up your booking page\.|Tell us about your business/.test(s1), 'Setup copy present')
    await p.close()
    p = await open('/portal/setup', 1280, 900, '&newowner=1')
    check(/Set up your booking page\./.test(await p.evaluate(() => document.body.innerText)), 'Setup welcome: Set up your booking page.')
    await p.close()

    // F2: a landmark is not an area, in Search, Explore, the live card and the address hint.
    p = await open('/client/search', 390, 844, '&worst=1&country=ng')
    let what = await p.evaluate(() => document.querySelector('.lc-cl-results')?.innerText || '')
    check(what && !/Opposite/.test(what) && /in Lagos/.test(what), `Search: the city, not the landmark: ${what.slice(0, 120)}`)
    await p.close()
    p = await open('/explore', 1280, 900, '&worst=1&country=ng')
    what = await p.evaluate(() => [...document.querySelectorAll('.lc-cl-result')].map((e) => e.innerText).join(' '))
    check(what && !/Opposite/.test(what), 'Explore: no landmark as the area')
    await p.close()
    p = await open('/portal/setup', 1280, 900, '&setup=1&worst=1')
    what = await p.evaluate(() => document.body.innerText)
    check(!/In Opposite/.test(what), 'Setup address hint: no landmark as the area')
    // F11: picker previews are sized.
    check(await p.evaluate(() => [...document.querySelectorAll('.ui-picker__img')].every((i) => i.getAttribute('width') && i.getAttribute('height'))), 'picker previews have a width and height')
    await p.evaluate(() => document.querySelector('.lc-setup__foot button[type=submit]')?.click()); await wait(900)
    const live = await p.evaluate(() => ({
        text: document.querySelector('.lc-golive')?.innerText || '',
        today: [...document.querySelectorAll('button, a')].filter((b) => b.textContent.trim() === 'Go to Today').length,
        imgs: [...document.querySelectorAll('.lc-golive img')].every((i) => i.getAttribute('width') && i.getAttribute('height')),
    }))
    check(live.text && !/Opposite/.test(live.text), `live card: no landmark as the area: ${live.text.slice(0, 80)}`)
    check(live.today === 1, `D10: one Go to Today on the live screen (${live.today})`)
    check(live.imgs, 'live card photos have a width and height')
    await p.close()

    // F3 and F4 on sign-up: the phone hint, its error, one password minimum.
    p = await open('/auth?tab=signup', 390, 844, '&guest=1')
    const up = await p.evaluate(() => ({ hint: document.querySelector('#phone-hint')?.textContent, place: document.querySelector('.auth-form input[name="password"]')?.placeholder, who: document.querySelector('.auth-brand .lc-home-ticket__who')?.textContent || '' }))
    check(/A business sees it only if you share it/.test(up.hint || ''), `sign-up phone hint: ${up.hint}`)
    check(up.place === 'At least 8 characters', `sign-up asks for 8 characters: ${up.place}`)
    for (const [name, value] of [['full_name', 'Tolu Bello'], ['email', 'tolu@example.com'], ['password', 'abcdefg'], ['confirmPassword', 'abcdefg']]) await p.type(`.auth-form input[name="${name}"]`, value)
    await p.click('.auth-go'); await wait(400)
    check(/Enter your phone number\./.test(await p.evaluate(() => document.body.innerText)), 'no phone: Enter your phone number.')
    await p.type('.auth-form input[name="phone"]', '+234 803 000 0000')
    await p.click('.auth-go'); await wait(400)
    check(/at least 8 characters/.test(await p.evaluate(() => document.body.innerText)), 'a 7-character password is refused, 8 asked for')
    await p.close()
    p = await open('/auth?tab=signup', 1280, 900, '&guest=1')
    const who = await p.evaluate(() => document.querySelector('.auth-brand .lc-home-ticket__who')?.textContent || '')
    check(who && !/^(Barber|Braider|Nail studio)$/.test(who), `sign-up ticket names a business, not a trade: ${who}`)
    await p.close()
    p = await open('/portal/settings', 390)
    await clickText(p, 'button', /Change password/); await wait(500)
    await p.type('.ui-sheet input[autocomplete="current-password"]', 'oldsecret')
    await p.type('.ui-sheet input[autocomplete="new-password"]', 'abcdefg')
    await clickText(p, '.ui-sheet button', /^Change password$/); await wait(400)
    check(/at least 8 characters/.test(await p.evaluate(() => document.querySelector('.ui-sheet')?.innerText || '')), 'Settings asks for the same 8')
    await p.close()

    // F12: the save line never loops.
    p = await open('/portal/services', 390)
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-save, .biz-save *')].every((e) => getComputedStyle(e).animationIterationCount !== 'infinite' && getComputedStyle(e, '::before').animationIterationCount !== 'infinite')), 'the saving dot is steady')
    await p.close()
}
