// Money: Insights say what no-shows cost and what reminders saved, figures count up, Book again keeps last time's extras, and the QR poster prints.

export default async ({ browser, url, check, server, root }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 390, vh = 844, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(900)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel)
    const card = (p) => p.evaluate(() => [...document.querySelectorAll('.lc-ins-card')].find((c) => /What reminders did/.test(c.textContent))?.textContent || '')

    // Insights in money
    let p = await open('/portal/insights', 1272, 900)
    await wait(1200)
    check(/No-shows cost you €18 this week\./.test(await text(p, '.lc-ins__say')), `the week is said in money: ${await text(p, '.lc-ins__say')}`)
    check(await p.evaluate(() => document.querySelector('.lc-ins__say').classList.contains('is-bad')), 'money lost reads as a loss')
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-ins-tile.is-bad')].some((t) => /Lost to no-shows/.test(t.textContent) && /€18/.test(t.textContent))), 'the no-show tile is in money and marked')
    const rem = await card(p)
    check(/Reminders went to 24 clients this week/.test(rem) && /Came22/.test(rem) && /No-shows1/.test(rem) && /€410/.test(rem), `reminders card has the counts: ${rem}`)
    check(/About €36 saved\./.test(rem), 'money saved by reminders is shown')
    check((await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'reminder_effect').map((c) => c[2]))).some((a) => a.p_business_id === 'b1' && a.p_days === 7), 'reminder figures follow the business and period')
    check(p.errors.length === 0, `no page errors on Insights: ${p.errors.join(' | ')}`)
    await p.close()

    // Figures roll up digit by digit (NumberFlow); the exact amount is in the text from the start,
    // so reading, finding and copying never meet a digit mid-roll.
    p = await browser.newPage()
    await p.setViewport({ width: 1272, height: 900 })
    await p.goto(`${url}/?path=${encodeURIComponent('/portal/insights')}`, { waitUntil: 'domcontentloaded' })
    await p.waitForFunction(() => document.querySelector('.lc-ins-hero__value'), { timeout: 5000 }).catch(() => {})
    await wait(1500)
    const hero = await p.evaluate(() => ({
        text: document.querySelector('.lc-ins-hero__value')?.textContent || '',
        rolls: Boolean(document.querySelector('.lc-ins-hero__value number-flow-react')),
    }))
    check(hero.rolls && /^€[\d,]+$/.test(hero.text), `the headline rolls and reads as the exact amount: ${hero.text}`)
    await p.close()

    p = await open('/portal/insights', 390, 844, '&fewreminders=1')
    await wait(1200)
    check(/at least ten reminded visits/.test(await card(p)) && !/saved\./.test(await card(p)), 'too few visits: no estimate, and it says why')
    await p.close()

    p = await open('/portal/insights', 390, 844, '&noreminders=1')
    await wait(1200)
    check(/day before and two hours before/.test(await card(p)), 'before the first reminder, the card explains what will show')
    await p.close()

    p = await open('/portal/insights', 390, 844, '&noinsights=1')
    await wait(1200)
    check(!(await p.evaluate(() => document.querySelector('.lc-ins__say'))), 'a new business gets no money sentence')
    await p.close()

    // Book again keeps last time's extras
    p = await open('/client', 390, 844, '&extras=1')
    await p.evaluate(() => [...document.querySelectorAll('.lc-again .ui-btn')].find((b) => /Book again/.test(b.textContent))?.click())
    await wait(1400)
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-bk-extras .ui-chip.is-selected')].some((c) => /\+ Beard trim/.test(c.textContent))), 'Book again ticks the extra from last time')
    check(await p.evaluate(() => /Haircut \+ Beard trim/.test(document.querySelector('.lc-bk-again')?.closest('.ui-sheet')?.textContent || document.body.textContent)), 'and books the whole thing')
    const slotCalls = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'get_available_slots').map((c) => c[2]))
    check(slotCalls.some((a) => Array.isArray(a.p_addon_ids) && a.p_addon_ids.includes('s2')), 'free times fit the extra')
    check(p.errors.length === 0, `no page errors on Book again: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('/client', 390, 844)
    await p.evaluate(() => [...document.querySelectorAll('.lc-again .ui-btn')].find((b) => /Book again/.test(b.textContent))?.click())
    await wait(1200)
    check(await p.evaluate(() => !document.querySelector('.lc-bk-extras .ui-chip.is-selected')), 'no extras last time, none ticked')
    await p.close()

    // QR poster
    p = await open('/portal/channels', 1272, 900)
    await p.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1 } })
    check(!(await p.evaluate(() => document.querySelector('.lc-poster-print'))), 'no print copy until the poster is opened')
    await p.evaluate(() => [...document.querySelectorAll('.lc-channel__action .ui-btn')].find((b) => /QR poster/.test(b.textContent))?.click())
    await wait(600)
    check(await p.evaluate(() => /Marque a sua próxima visita/.test(document.querySelector('.lc-poster-sheet .lc-poster')?.textContent || '')), 'a Portuguese business gets a Portuguese poster')
    check(await p.evaluate(() => /Femtos Barbearia/.test(document.querySelector('.lc-poster-sheet .lc-poster').textContent) && /locappoint\.com\/femtos-barbearia|femtos-barbearia/.test(document.querySelector('.lc-poster__link').textContent)), 'the poster has the name and the link')
    check(await p.evaluate(() => Boolean(document.querySelector('.lc-poster-sheet .lc-poster__qr svg path')?.getAttribute('d'))), 'the poster has the code')
    await p.evaluate(() => [...document.querySelectorAll('.lc-poster-sheet .ui-seg button, .lc-poster-sheet [role="radio"]')].find((b) => /English/.test(b.textContent))?.click())
    await wait(300)
    check(await p.evaluate(() => /Book your next visit/.test(document.querySelector('.lc-poster-sheet .lc-poster').textContent) && /Book your next visit/.test(document.querySelector('.lc-poster-print .lc-poster').textContent)), 'switching to English changes the preview and the print')
    const ratio = await p.evaluate(() => { const r = document.querySelector('.lc-poster-sheet .lc-poster').getBoundingClientRect(); return r.height / r.width })
    check(Math.abs(ratio - 297 / 210) < 0.02, `the preview is A4 shaped: ${ratio.toFixed(3)}`)
    const qrShare = await p.evaluate(() => document.querySelector('.lc-poster-sheet .lc-poster__qr').getBoundingClientRect().width / document.querySelector('.lc-poster-sheet .lc-poster').getBoundingClientRect().width)
    check(qrShare > 0.45, `the code is big enough to scan across a counter: ${qrShare.toFixed(2)}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-poster-sheet .ui-btn')].find((b) => /^Print/.test(b.textContent.trim()))?.click())
    check((await p.evaluate(() => window.__printed)) === 1, 'Print opens the print dialog')

    // Download poster saves the whole poster as an A4 image, not just the code
    await p.evaluate(() => {
        window.__saved = []
        HTMLAnchorElement.prototype.click = function () { window.__saved.push({ name: this.download, href: this.href }) }
    })
    await p.evaluate(() => [...document.querySelectorAll('.lc-poster-sheet .ui-btn')].find((b) => /Download poster/.test(b.textContent))?.click())
    // Drawing the poster can take a few seconds on a busy machine: wait for the file, not a fixed time.
    await p.waitForFunction(() => window.__saved.some((s) => /qr-poster\.png$/.test(s.name)), { timeout: 15000 }).catch(() => {})
    const png = await p.evaluate(async () => {
        const saved = window.__saved.find((s) => /qr-poster\.png$/.test(s.name))
        if (!saved) return null
        const img = new Image()
        await new Promise((r) => { img.onload = r; img.src = saved.href })
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const dark = (x, y) => ctx.getImageData(x, y, 1, 1).data.slice(0, 3).reduce((a, b) => a + b, 0) < 200
        // Rows with ink: brand, headline, name, code, words, footer, spread down the page.
        const inked = []
        for (let y = 0; y < img.height; y += 8) {
            const row = ctx.getImageData(0, y, img.width, 1).data
            let n = 0
            for (let i = 0; i < row.length; i += 4) if (row[i] + row[i + 1] + row[i + 2] < 600) n += 1
            if (n > 0) inked.push(y)
        }
        return { name: saved.name, w: img.width, h: img.height, corner: dark(4, 4), first: inked[0], last: inked[inked.length - 1] }
    })
    check(png && png.name === 'femtos-barbearia-qr-poster.png', `the poster downloads as a named image: ${png?.name}`)
    check(png && png.w === 1240 && png.h === 1754, `the image is A4 shaped: ${png?.w}x${png?.h}`)
    check(png && !png.corner && png.first < 150 && png.last > 1550, `the image is the whole poster, top to bottom: ${JSON.stringify(png)}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-poster-sheet .ui-btn')].find((b) => /Just the QR code/.test(b.textContent))?.click())
    await wait(400)
    check(await p.evaluate(() => window.__saved.some((s) => s.name === 'femtos-barbearia-booking-qr.png')), 'the code alone can still be saved')

    await p.emulateMediaType('print')
    await wait(200)
    const printed = await p.evaluate(() => ({
        app: getComputedStyle(document.getElementById('root')).display,
        sheet: getComputedStyle(document.querySelector('.ui-sheet')).display,
        poster: getComputedStyle(document.querySelector('.lc-poster-print')).display,
        width: document.querySelector('.lc-poster-print .lc-poster').getBoundingClientRect().width,
    }))
    check(printed.app === 'none' && printed.sheet === 'none' && printed.poster === 'block', `only the poster prints: ${JSON.stringify(printed)}`)
    check(Math.abs(printed.width - 793.7) < 3, `the printed poster is A4 wide: ${printed.width}`)
    const fit = await p.evaluate(() => ({ page: document.documentElement.scrollHeight, room: document.querySelector('.lc-poster-print .lc-poster').getBoundingClientRect().bottom - document.querySelector('.lc-poster-print .lc-poster__by').getBoundingClientRect().bottom }))
    check(fit.page <= 1123 && fit.room > 20, `the poster prints whole on one A4 page: ${JSON.stringify(fit)}`)
    await p.emulateMediaType('screen')
    await p.evaluate(() => document.querySelector('.ui-sheet .ui-iconbtn[aria-label="Close"]').click())
    await wait(500)
    check(!(await p.evaluate(() => document.querySelector('.lc-poster-print'))), 'closing the poster removes the print copy')
    check(p.errors.length === 0, `no page errors on Channels: ${p.errors.join(' | ')}`)
    await p.close()

    for (const [w, h] of [[320, 640], [390, 844], [1024, 768]]) {
        p = await open('/portal/channels', w, h)
        await p.evaluate(() => [...document.querySelectorAll('.lc-channel__action .ui-btn')].find((b) => /QR poster/.test(b.textContent))?.click())
        await wait(600)
        check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.querySelector('.ui-sheet__panel').scrollWidth <= document.querySelector('.ui-sheet__panel').clientWidth), `the poster sheet fits at ${w}px`)
        check(await p.evaluate(() => [...document.querySelectorAll('.lc-poster-sheet .ui-btn svg')].every((i) => i.getBoundingClientRect().width >= 16)), `poster buttons keep their icons at ${w}px`)
        await p.close()
        p = await open('/portal/insights', w, h)
        await wait(1200)
        check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `insights fit at ${w}px`)
        await p.close()
    }

    // africa1: every country's currency, the same in the app and in emails and WhatsApp, and each
    // written the way price lists there write it.
    const app = await server.ssrLoadModule(`${root}/src/constants/countries.js`)
    const fn = await server.ssrLoadModule(`${root}/supabase/functions/_shared/money.ts`)
    const same = Object.keys(app.COUNTRY_INFO).every((c) => app.COUNTRY_INFO[c].currency === fn.COUNTRY_CURRENCY[c]) && Object.keys(fn.COUNTRY_CURRENCY).length === Object.keys(app.COUNTRY_INFO).length
    check(same && JSON.stringify(app.LOCAL_SIGN) === JSON.stringify(fn.LOCAL_SIGN), 'the app and the emails agree on every country\'s currency and sign')
    const nb = (t) => t.replace(/[\u00a0\u202f]/g, ' ')
    const shown = ['GHS', 'KES', 'ZAR', 'XOF', 'USD', 'EUR', 'NGN'].map((c) => nb(app.moneyFormat(c, { maximumFractionDigits: 0 }).format(1500)))
    check(JSON.stringify(shown) === JSON.stringify(['GH₵1,500', 'KSh 1,500', 'R 1,500', 'F CFA 1,500', '$1,500', '€1,500', '₦1,500']), `prices read as people there write them: ${shown.join(' | ')}`)
    const mailed = ['GHS', 'KES', 'NGN'].map((c) => nb(fn.formatMoney(1500, c)))
    check(JSON.stringify(mailed) === JSON.stringify(['GH₵1,500', 'KSh 1,500', '₦1,500']), `emails write them the same: ${mailed.join(' | ')}`)
    check(app.currencyOf('ZW') === 'USD' && app.currencyOf('GH') === 'GHS' && app.currencyOf('PT') === 'EUR' && app.currencyOf('NG') === 'NGN', 'Zimbabwe prices in dollars; the rest in their own money')
    check(app.JOIN_COUNTRY_OPTIONS.slice(0, 2).map((o) => o.value).join() === 'PT,NG' && app.JOIN_COUNTRY_OPTIONS.length === 22, 'Portugal and Nigeria first, then twenty African countries')

    // Phone numbers: an example in each country's own shape, and the number formatted and checked as typed.
    const phone = await server.ssrLoadModule(`${root}/src/components/ui/PhoneField.jsx`)
    const examples = ['GH', 'KE', 'ZW', 'CV', 'NG', 'PT'].map((c) => phone.phoneExample(c))
    check(examples.every(Boolean) && examples[0] === '023 123 4567' && examples[5] === '912 345 678', `a phone example for every country: ${examples.join(' | ')}`)
    const typed = [['0241234567', 'GH', '+233241234567'], ['0712345678', 'KE', '+254712345678'], ['0771234567', 'ZW', '+263771234567'], ['9911234', 'CV', '+2389911234']].every(([n, c, e]) => { const r = phone.parsePhone(n, c); return r.valid && r.e164 === e })
    check(typed, 'Ghana, Kenya, Zimbabwe and Cape Verde numbers are read and saved in full')

    // A Ghana business: prices in cedis on its page, and Payments says clients pay at the visit.
    p = await open('/ama-braids', 390, 844, '&bizcountry=GH&guest=1&nobiz=1')
    const menu = await p.evaluate(() => document.body.innerText)
    check(/GH₵150/.test(menu) && !/€/.test(menu), 'a Ghana page prices in cedis')
    await p.close()
    p = await open('/portal/payments', 390, 844, '&bizcountry=GH')
    const pay = await p.evaluate(() => document.body.innerText)
    check(/Clients pay you at the visit/.test(pay) && /in cedis/.test(pay) && !/could not load/.test(pay), 'Payments in Ghana says pay at the visit, in cedis')
    check(!(await p.evaluate(() => window.__calls.some((c) => c[0] === 'fn' && c[1] === 'payouts'))), 'no payout lookup for a business that is paid at the visit')
    await p.close()
}
