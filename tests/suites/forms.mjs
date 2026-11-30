// clean3a: one button system, every small control a 44px tap on touch (real hit test), Setup says when it
// has no service, landmarks never stand in for an area, the phone copy follows the contact rules, one
// password minimum, sized images, no looping save dot, strips that fade where they hold more.

import { settle } from './settle.mjs'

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
    await p.evaluate(() => document.querySelector('.biz-tab--new')?.click()); await wait(700)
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

    // clean3b: every message rises above the button pressed, one at a time; pages that save as you go
    // use the bottom-centre host; a sheet speaks from its footer and hides the page's pop-up.
    const pops = (p) => p.evaluate(() => [...document.querySelectorAll('.ui-popalert')].filter((e) => e.getClientRects().length).map((e) => {
        const r = e.getBoundingClientRect()
        return { text: e.innerText, tone: ['danger', 'warning', 'info'].find((t) => e.classList.contains(`is-${t}`)), top: r.top, bottom: r.bottom, left: r.left, right: r.right, host: Boolean(e.closest('.ui-pagealert')), foot: Boolean(e.closest('.ui-sheet__foot')) }
    }))
    const above = (p, pop, sel) => p.evaluate((b, sel) => {
        const el = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length)
        if (!el) return false
        const r = el.getBoundingClientRect()
        return b <= r.top + 1 && r.top - b < 24
    }, pop.bottom, sel)

    // F5: sign in with nothing typed; sign up with passwords that differ; forgot with no email.
    for (const vw of [390, 1280]) {
        p = await open('/auth', vw, 844, '&guest=1')
        await p.click('.auth-go'); await wait(400)
        list = await pops(p)
        check(list.length === 1 && list[0].tone === 'warning' && /Enter your email/.test(list[0].text) && await above(p, list[0], '.auth-go'), `sign in ${vw}: one amber pop-up above Sign in: ${JSON.stringify(list.map((x) => x.text))}`)
        check(await p.evaluate(() => !document.querySelector('.auth-alert--error')), `sign in ${vw}: nothing at the top of the form`)
        await clickText(p, '.ui-popalert__act', /Show me/); await wait(300)
        check(await p.evaluate(() => document.activeElement?.id === 'email' && document.activeElement.getAttribute('aria-invalid') === 'true'), `sign in ${vw}: Show me goes to the email box, marked`)
        await p.close()
    }
    p = await open('/auth?tab=signup', 390, 844, '&guest=1')
    for (const [name, value] of [['full_name', 'Tolu Bello'], ['phone', '+234 803 000 0000'], ['email', 'tolu@example.com'], ['password', 'abcdefgh'], ['confirmPassword', 'abcdefgx']]) await p.type(`.auth-form input[name="${name}"]`, value)
    await p.click('.auth-go'); await wait(400)
    list = await pops(p)
    check(list.length === 1 && /do not match/.test(list[0].text) && await above(p, list[0], '.auth-go'), `sign up: mismatch above Create account: ${list.map((x) => x.text)}`)
    check(await p.evaluate(() => document.querySelector('#confirmPassword')?.getAttribute('aria-invalid') === 'true'), 'sign up: the second password box is marked')
    await p.close()
    p = await open('/forgot-password', 320, 640, '&guest=1')
    await p.click('.auth-go'); await wait(400)
    list = await pops(p)
    check(list.length === 1 && list[0].tone === 'warning' && await above(p, list[0], '.auth-go'), `forgot at 320: amber above Send reset link: ${list.map((x) => x.text)}`)
    await p.close()

    // F6: Setup step 1 with nothing filled in sums it up above Continue.
    p = await open('/portal/setup', 390, 844, '&newowner=1')
    await clickText(p, 'button', /Let's start/); await wait(400)
    await p.evaluate(() => document.querySelector('.lc-setup__foot button[type=submit]')?.click()); await wait(400)
    list = await pops(p)
    check(list.length === 1 && /things to fix: business name/.test(list[0].text) && await above(p, list[0], '.lc-setup__foot button[type=submit]'), `Setup step 1: the problems summed up above Continue: ${list.map((x) => x.text)}`)
    await clickText(p, '.ui-popalert__act', /Show me/); await wait(500)
    check(await p.evaluate(() => document.activeElement?.getAttribute('aria-invalid') === 'true'), 'Setup: Show me focuses the first marked box')
    await p.close()

    // Contact: the summary above Send message.
    p = await open('/contact', 390, 844, '&guest=1')
    await p.evaluate(() => document.querySelector('form button[type=submit]')?.click()); await wait(400)
    list = await pops(p)
    check(list.length === 1 && /3 things to fix: name, email and message/.test(list[0].text) && await above(p, list[0], 'form button[type=submit]'), `contact: summary above Send: ${list.map((x) => x.text)}`)
    await p.close()

    // F7: New booking with no time: our pop-up from the footer, never the browser's bubble.
    p = await open('/portal/calendar', 390)
    await p.evaluate(() => document.querySelector('.biz-tab--new')?.click()); await wait(700)
    check(await p.evaluate(() => document.querySelector('#biz-new-booking')?.noValidate === true), 'new booking: the browser does not check the form')
    await p.evaluate(() => document.querySelector('.ui-sheet__foot button[type=submit]')?.click()); await wait(400)
    list = await pops(p)
    check(list.length === 1 && list[0].foot && /Pick a time/.test(list[0].text), `new booking: Pick a time rises from the footer: ${JSON.stringify(list)}`)
    await p.close()

    // F9 and D1: an autosave that failed rises at the bottom centre, above the tab bar on a phone.
    p = await open('/portal/settings', 390)
    const name = await p.$('.biz-st__namefield input')
    await p.evaluate((el) => el.select(), name); await name.type('Femi Bello')
    // The connection stays down: every save fails until it comes back.
    await p.evaluate(() => Object.defineProperty(window, '__failNext', { get: () => true, set: () => {}, configurable: true })); await wait(2400)
    list = await pops(p)
    const bar = await p.evaluate(() => document.querySelector('.biz-tabbar')?.getBoundingClientRect().top || 0)
    check(list.length === 1 && list[0].host && list[0].tone === 'danger' && /Not saved/.test(list[0].text) && list[0].bottom <= bar + 1, `settings 390: Not saved at the bottom, above the tab bar: ${JSON.stringify(list)} bar ${bar}`)
    check(list[0] && list[0].right - list[0].left <= 480, 'the bottom pop-up is 480 at most')
    await wait(1500)
    check((await pops(p)).length === 1, 'it stays up while autosave keeps trying, no flicker')
    await p.evaluate(() => { delete window.__failNext })
    await clickText(p, '.ui-popalert__act', /Try again/); await wait(1600)
    check((await pops(p)).length === 0, 'Try again saves and the pop-up goes')
    await p.close()
    p = await open('/portal/page', 1280, 800)
    const field = await p.$('.biz-bp__name')
    await p.evaluate((el) => { el.focus(); el.select() }, field); await p.keyboard.press('Backspace'); await wait(1200)
    list = await pops(p)
    const column = await p.evaluate(() => { const r = document.querySelector('.biz-content').getBoundingClientRect(); return [r.left, r.right] })
    const mid = list[0] ? (list[0].left + list[0].right) / 2 : 0
    check(list.length === 1 && list[0].host && list[0].tone === 'warning' && Math.abs(mid - (column[0] + column[1]) / 2) < 4, `business page 1280: amber at the bottom, centred on the content column: ${JSON.stringify(list)} ${column}`)
    // D4: a sheet over the page speaks for itself; the page's pop-up waits.
    await clickText(p, 'button.biz-bp__quietbtn', /Change address/); await wait(600)
    const hidden = await p.evaluate(() => Boolean(document.querySelector('.ui-sheet')) && getComputedStyle(document.querySelector('.ui-pagealert')).display === 'none')
    check(hidden, 'a sheet open over the page hides the page pop-up')
    await p.close()

    // One at a time, everywhere checked.
    p = await open('/portal/settings', 390)
    await clickText(p, 'button', /Change password/); await wait(500)
    await clickText(p, '.ui-sheet button', /^Change password$/); await wait(400)
    list = await pops(p)
    check(list.length === 1 && list[0].foot && /things to fix/.test(list[0].text), `password sheet: one summed pop-up from the footer: ${list.map((x) => x.text)}`)
    await p.close()

    // adminalert1: an admin press that fails answers just above the button pressed (or bottom centre for
    // a toolbar export or a ticket's status); load failures stay where the list would be.
    const failOnce = (p, name) => p.evaluate((n) => { window.__failRpc = n; window.__failMessage = 'That did not save. Try again.' }, name)
    const oneRed = async (p, sel, where) => {
        const list = await pops(p)
        const ok = list.length === 1 && list[0].tone === 'danger' && (sel ? await above(p, list[0], sel) : list[0].host)
        check(ok, `admin ${where}: one red pop-up ${sel ? 'just above the buttons' : 'at the bottom centre'}: ${JSON.stringify(list.map((x) => [x.tone, x.text, Math.round(x.bottom)]))}`)
        check(!(await p.evaluate(() => [...document.querySelectorAll('.al-error, .ad-error, .admin-login__error')].some((e) => e.getClientRects().length && /did not save/.test(e.textContent)))), `admin ${where}: no old error line as well`)
    }
    p = await open('/admin-view/verification', 1280, 900, '&guest=1&ver=b1')
    await failOnce(p, 'admin_review_verification')
    await clickText(p, '.al-panel__foot .ui-btn--dense', /^Not yet$/); await settle(p)
    await oneRed(p, '.al-panel__foot', 'verification, Not yet')
    await p.close()
    p = await open('/admin-view/blocks', 1280, 900, '&guest=1&blk=bk1')
    await failOnce(p, 'admin_review_block')
    await p.evaluate(() => [...document.querySelectorAll('.al-panel__foot .ui-btn--dense')].find((b) => !b.disabled)?.click()); await settle(p)
    await oneRed(p, '.al-panel__foot', 'blocks, a decision')
    await p.close()
    p = await open('/admin-shell/support', 1280, 900, '&guest=1&ticket=st1')
    await p.evaluate(() => { const t = document.querySelector('#ad-reply-text'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, 'We are on it.'); t.dispatchEvent(new Event('input', { bubbles: true })) })
    await failOnce(p, 'admin_reply')
    await clickText(p, '.ad-reply__bar .ui-btn--primary', /Send/); await settle(p)
    await oneRed(p, '.ad-reply__bar', 'support, Send')
    await p.close()
    p = await open('/admin-view/bookings', 1280, 900, '&guest=1')
    await p.evaluate(() => { window.__failRpc = true })
    await p.evaluate(() => document.querySelector('[aria-label="Export every match as a spreadsheet"]')?.click()); await settle(p)
    await oneRed(p, null, 'bookings, Export')
    check(/Try again/.test((await pops(p))[0]?.text || ''), 'a failed export offers Try again')
    await p.close()
}
