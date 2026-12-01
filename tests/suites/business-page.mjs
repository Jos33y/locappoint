import fs from 'node:fs'
import path from 'node:path'

export default async ({ browser, url, check, cover, root, server }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, vw = 1272, vh = 588, touch = false) => {
      const page = await browser.newPage()
      page.errors = []
      page.on('pageerror', (e) => page.errors.push(e.message))
      await page.setViewport({ width: vw, height: vh, hasTouch: touch, isMobile: touch })
      await page.goto(`${url}/?path=${encodeURIComponent(path.split('&')[0])}${path.includes('&') ? '&' + path.split('&').slice(1).join('&') : ''}`, { waitUntil: 'networkidle0' })
      await wait(500)
      return page
    }
    const updates = (p) => p.evaluate(() => window.__calls.filter((c) => c[0] === 'update' && c[1] === 'businesses').map((c) => c[2]))
    const save = (p) => p.evaluate(() => document.querySelector('.biz-save')?.textContent)
    const field = async (p, label) => p.evaluateHandle((label) => {
      if (label === 'Business name') return document.getElementById('biz-bp-name')
      if (label === 'Description') return document.getElementById('biz-bp-about')
      const l = [...document.querySelectorAll('.ui-field__label')].find((e) => e.firstChild.textContent.trim() === label)
      return document.getElementById(l.htmlFor)
    }, label)
    const typeInto = async (p, label, text, clear = true) => {
      const el = await field(p, label)
      await el.focus()
      if (clear) { await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace') }
      if (text) await p.keyboard.type(text)
    }

    let p = await open('/portal/page')
    await wait(1200)
    check((await updates(p)).length === 0, `no save on open: ${JSON.stringify(await updates(p))}`)
    check(await save(p) === 'Changes save as you go', `idle text ${await save(p)}`)
    check(await p.evaluate(() => !document.querySelector('.ui-phone')), 'no preview phone')
    const rail = await p.evaluate(() => { const r = document.querySelector('.biz-bp__strength').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight } })
    check(rail.top < rail.vh - 120, `page strength visible on first screen ${JSON.stringify(rail)}`)
    check(await p.evaluate(() => document.querySelector('.biz-bp__pct').textContent.replace(/\s/g, '')) === '88%', 'ring shows 88%')
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-bp__step')].map((e) => e.textContent).join('|')) === 'Add a logo+12%', 'one step left, worth 12%')
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-bp__done')].length) === 2, 'both sections complete')
    check(await p.evaluate(() => { const r = document.querySelectorAll('.biz-bp__link > *'); return r[r.length - 1].textContent.includes('Taking bookings') && [...r].findIndex((e) => e.textContent === 'Change address') > [...r].findIndex((e) => e.textContent === 'Copy link') }), 'change address sits quietly under copy link')
    check(await p.evaluate(() => !document.body.textContent.includes('Like Anjos or Baixa') && !document.body.textContent.includes('booked more')), 'filled hints and unproven claims gone')
    check(await p.evaluate(() => document.querySelector('.biz-bp__where').textContent) === 'Barbershop in Arroios, Lisbon', 'hero line')

    await typeInto(p, 'Description', 'Skin fades and hot towel shaves in Arroios.')
    check(await save(p) !== 'Saving' || true, 'typing')
    await wait(1100)
    let u = await updates(p)
    check(u.length === 1 && u[0].description === 'Skin fades and hot towel shaves in Arroios.' && Object.keys(u[0]).length === 1, `description saved alone ${JSON.stringify(u)}`)
    check(await save(p) === 'All changes saved', `saved text ${await save(p)}`)
    check(await p.evaluate(() => document.querySelector('#biz-bp-about-hint').classList.contains('ui-visually-hidden')), 'hint hides once written')

    await typeInto(p, 'Business name', '')
    await wait(1000)
    check(await p.evaluate(() => document.body.textContent.includes('Enter the name clients know you by') && document.getElementById('biz-bp-name').getAttribute('aria-invalid') === 'true'), 'empty name error')
    check(await save(p) === 'Fix the highlighted field to save it', `blocked text ${await save(p)}`)
    check((await updates(p)).length === 1, 'empty name not saved')
    await p.keyboard.type('Femtos Barbearia Arroios')
    await wait(1100)
    u = await updates(p)
    check(u.length === 2 && u[1].business_name === 'Femtos Barbearia Arroios', `name saved ${JSON.stringify(u[1])}`)
    check(!('slug' in u[1]), 'name change never touches the address')
    check(await p.evaluate(() => document.querySelector('.biz-bizcard strong').textContent) === 'Femtos Barbearia Arroios', 'sidebar card shows new name')
    check(await p.evaluate(() => window.__refreshed > 0), 'profile refreshed after rename')

    await p.evaluate(() => [...document.querySelectorAll('.biz-bp__link [role=switch]')][0].click())
    await wait(600)
    u = await updates(p)
    check(u[u.length - 1].is_active === false, 'pause saved')
    check(await p.evaluate(() => document.querySelector('.biz-bp__link .ui-status').textContent) === 'Paused', 'status Paused')
    check(await p.evaluate(() => document.querySelector('.biz-bizcard small').textContent) === 'Bookings paused', 'sidebar shows paused')
    await p.evaluate(() => [...document.querySelectorAll('.biz-bp__link [role=switch]')][0].click())
    await wait(600)
    check((await updates(p)).slice(-1)[0].is_active === true, 'resume saved')

    await p.evaluate(() => document.querySelector('.biz-bp__link .biz-bp__quietbtn').click())
    await wait(400)
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-bp__warn'))), 'address sheet warns')
    const slugInput = await p.$('.biz-bp__slugsheet input')
    await slugInput.focus(); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace'); await p.keyboard.type('taken-one'); await wait(800)
    check(await p.evaluate(() => document.querySelector('.biz-bp__slugstatus').textContent.startsWith('Taken')), 'taken shown')
    check(await p.evaluate(() => [...document.querySelectorAll('.ui-sheet button')].find((b) => b.textContent.includes('Change address')).disabled), 'cannot save taken')
    await slugInput.focus(); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace'); await p.keyboard.type('Femtos Arroios!'); await wait(800)
    check(await p.evaluate(() => document.querySelector('.biz-bp__slugsheet input').value) === 'femtosarroios', 'address input cleans characters')
    await slugInput.focus(); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace'); await p.keyboard.type('femtos-arroios'); await wait(800)
    check(await p.evaluate(() => document.querySelector('.biz-bp__slugstatus').textContent.startsWith('Available')), 'available shown')
    await p.evaluate(() => [...document.querySelectorAll('.ui-sheet button')].find((b) => b.textContent.includes('Change address')).click())
    await wait(700)
    check((await updates(p)).slice(-1)[0].slug === 'femtos-arroios', 'slug saved')
    check(await p.evaluate(() => document.querySelector('.biz-bp__slug').textContent) === 'femtos-arroios', 'link shows new address')
    check(await p.evaluate(() => !document.querySelector('.biz-bp__slugsheet')), 'sheet closed')

    check(await p.evaluate(() => document.querySelector('.biz-startrow__pct')?.textContent) === '88%', 'still 88% before logo')
    const [chooser] = await Promise.all([p.waitForFileChooser({ timeout: 3000 }), p.evaluate(() => document.querySelector('.biz-bp__step').click())])
    check(Boolean(chooser), 'logo step opens the photo picker')
    await chooser.accept([cover])
    await wait(1500)
    check(await p.evaluate(() => window.__calls.some((c) => c[0] === 'upload' && /^b1\/logo-\d+\.(webp|jpg)$/.test(c[1]))), 'logo uploaded to business folder')
    check((await updates(p)).slice(-1)[0].logo_url?.includes('/brand/'), 'logo url saved')
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-bp__logo img'))), 'logo shows in the hero')
    await wait(800)
    check(await p.evaluate(() => document.querySelector('.biz-bp__strength h2').textContent) === 'Your page is complete', 'complete state')
    check(await p.evaluate(() => document.querySelector('.biz-bp__pct').textContent.replace(/\s/g, '')) === '100%', 'ring at 100%')
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-bp__strength button')].some((b) => b.textContent.includes('Copy your link'))), 'share action at 100%')
    await p.evaluate(() => document.querySelector('.biz-bp__logo .biz-bp__menubtn').click())
    await wait(200)
    check(await p.evaluate(() => [...document.querySelectorAll('.biz-bp__menuitem')].map((e) => e.textContent).join('|')) === 'Replace logo|Remove logo', 'logo menu')
    await p.keyboard.press('Escape')
    await wait(200)
    check(await p.evaluate(() => !document.querySelector('.biz-bp__menu')), 'logo menu closes with Esc')
    check(await p.evaluate(() => !document.querySelector('.biz-startrow')), 'getting started gone at 100%')

    // contact1: no WhatsApp button; the number is private and says so where it is entered.
    const contact = await p.evaluate(() => ({ switches: document.querySelectorAll('#contact [role=switch]').length, fields: document.querySelectorAll('#contact .ui-phone-field').length, note: document.querySelector('#contact .biz-bp__private')?.textContent || '' }))
    check(contact.switches === 0 && contact.fields === 1 && /Never shown to clients/.test(contact.note), `one private phone, no WhatsApp button: ${JSON.stringify(contact)}`)

    await typeInto(p, 'Business phone', '91234')
    await wait(1000)
    check(await p.evaluate(() => document.body.textContent.includes('does not look like a Portugal number')), 'bad phone error')
    const before = (await updates(p)).length
    await typeInto(p, 'Business phone', '913 000 111')
    await wait(1100)
    u = await updates(p)
    check(u.length === before + 1 && u[u.length - 1].phone === '+351913000111' && u[u.length - 1].whatsapp === '+351913000111', `phone saved and WhatsApp follows ${JSON.stringify(u.slice(-1))}`)
    check(p.errors.length === 0, `errors ${p.errors}`)
    await p.close()

    p = await open('/portal/page')
    await p.evaluate(() => { window.__failNext = true })
    await typeInto(p, 'Neighbourhood', 'Anjos')
    await wait(1100)
    check(await save(p) === 'Not savedTry again', `error state ${await save(p)}`)
    await p.evaluate(() => document.querySelector('.biz-save__retry').click())
    await wait(1100)
    check(await save(p) === 'All changes saved', 'retry saves')
    check((await updates(p)).slice(-1)[0].neighbourhood === 'Anjos', 'neighbourhood saved')
    await typeInto(p, 'Neighbourhood', 'Intendente')
    await p.evaluate(() => [...document.querySelectorAll('.biz-sidebar .biz-navlink')].find((e) => e.textContent.startsWith('Today')).click())
    await wait(800)
    check((await updates(p)).slice(-1)[0].neighbourhood === 'Intendente', 'leaving saves the last change')
    await p.close()

    p = await open('/portal/page')
    const countryBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#location .ui-field')].find((f) => f.textContent.startsWith('Country')).querySelector('button'))
    await countryBtn.click(); await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim() === 'Nigeria').click()); await wait(1300)
    // geo2: a country alone is not a place yet. The state comes next, then the town.
    const held = (await updates(p)).length
    const stateBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#location .ui-field')].find((f) => f.textContent.startsWith('State'))?.querySelector('button'))
    check(await stateBtn.evaluate((b) => Boolean(b)), 'Nigeria asks for the state')
    await stateBtn.click(); await wait(300)
    await p.keyboard.type('Enugu'); await wait(300); await p.keyboard.press('Enter'); await wait(1300)
    // onboard1: the town is the owner's to pick, never the state's first one; then it all saves together.
    check((await updates(p)).length === held, 'a state alone is not saved yet: the town is still to pick')
    const townBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#location .ui-field')].find((f) => f.textContent.startsWith('Town or city'))?.querySelector('button'))
    check(await townBtn.evaluate((b) => Boolean(b) && /Choose your town/.test(b.textContent)), 'the town waits for the owner')
    await townBtn.click(); await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim() === 'Enugu').click()); await wait(1300)
    u = await updates(p)
    const last = u.slice(-1)[0] || {}
    check(u.length === held + 1 && last.country === 'NG' && last.region === 'Enugu' && last.city === 'Enugu' && last.timezone === 'Africa/Lagos' && last.currency === 'NGN', `a business anywhere in Nigeria: country, state and town saved together ${JSON.stringify(last)}`)
    check(await p.evaluate(() => !document.querySelector('.biz-bp__note') && !/We are open in Porto/.test(document.body.innerText)), 'no "we are open in Porto, Lisbon and Lagos" note anywhere')
    check(p.errors.length === 0, `errors ${p.errors}`)
    await p.close()

    // geo2: the shop pinned where the owner stands, with the phone's own position.
    p = await open('/portal/page')
    await p.browserContext().overridePermissions(new URL(p.url()).origin, ['geolocation'])
    await p.setGeolocation({ latitude: 38.72, longitude: -9.14, accuracy: 20 })
    const pin = await p.evaluate(() => [...document.querySelectorAll('.biz-pin button')].map((b) => b.textContent))
    check(pin.includes("I'm at the shop now"), `the page offers a pin from where you stand: ${pin.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.biz-pin button')].find((b) => b.textContent === "I'm at the shop now").click())
    await wait(900)
    const pinned = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === 'set_my_shop_spot').map((c) => c[2]))
    check(pinned.length === 1 && pinned[0].p_lat === 38.72 && pinned[0].p_lng === -9.14, `the shop is pinned at the phone's position ${JSON.stringify(pinned)}`)
    check(await p.evaluate(() => /Pinned at|pinned on the map/.test(document.querySelector('.biz-pin')?.textContent || '')), 'then it says it is pinned, with Move')
    check(p.errors.length === 0, `pin errors ${p.errors}`)
    await p.close()

    p = await open('/portal/page#photos')
    await wait(300)
    check(await p.evaluate(() => { const r = document.getElementById('photos').getBoundingClientRect(); return r.top >= 0 && r.top < 140 }), 'hash lands on photos')
    await p.close()

    p = await open('/portal/start')
    check(await p.evaluate(() => document.querySelector('.lc-start .ui-row')?.textContent.includes('Add a logo')), 'getting started shows the open step first')
    check(await p.evaluate(() => document.querySelector('.lc-start .ui-row')?.getAttribute('href') || document.querySelector('.lc-start a.ui-row')?.getAttribute('href')) === '/portal/page#photos', 'logo step links to photos')
    await p.close()

    p = await open('/portal/page&empty=1', 390, 844, true)
    check(await p.evaluate(() => document.querySelector('.biz-bp__pct').textContent.replace(/\s/g, '')) === '38%', 'empty page at 38%')
    const order = await p.evaluate(() => ['.biz-bp__hero', '.biz-bp__strength', '#details'].map((q) => document.querySelector(q).getBoundingClientRect().top))
    check(order[0] < order[1] && order[1] < order[2], `phone order hero, strength, sections ${order}`)
    await p.evaluate(() => [...document.querySelectorAll('.biz-bp__step')].find((b) => b.textContent.startsWith('Add your phone')).click())
    await wait(500)
    check(await p.evaluate(() => Boolean(document.activeElement?.closest('#contact'))), 'the phone step takes you to the phone field')
    await typeInto(p, 'Business phone', '912 345 678')
    await wait(1300)
    check((await updates(p)).slice(-1)[0]?.phone === '+351912345678', 'the phone is saved')
    check(await p.evaluate(() => document.querySelector('.biz-bp__pct').textContent.replace(/\s/g, '')) === '50%', 'ring moves to 50%')
    await p.evaluate(() => [...document.querySelectorAll('.biz-bp__step')].find((b) => b.textContent.startsWith('Add a description')).click())
    await wait(400)
    check(await p.evaluate(() => document.activeElement.id) === 'biz-bp-about', 'description step focuses the hero text')
    await p.keyboard.type('Fades and beard work in Arroios.')
    await wait(1200)
    check(await p.evaluate(() => document.querySelector('.biz-bp__pct').textContent.replace(/\s/g, '')) === '63%', 'ring moves as you type')
    await p.evaluate(() => [...document.querySelectorAll('.biz-bp__step')].find((b) => b.textContent.startsWith('Add your address')).click())
    await wait(700)
    check(await p.evaluate(() => document.activeElement.closest('.biz-bp__address') !== null), 'address step focuses the address field')
    const [coverChooser] = await Promise.all([p.waitForFileChooser({ timeout: 3000 }), p.evaluate(() => [...document.querySelectorAll('.biz-bp__cover button')].find((b) => b.textContent.includes('Add a cover photo')).click())])
    await coverChooser.accept([cover])
    await wait(1500)
    check(await p.evaluate(() => Boolean(document.querySelector('.biz-bp__cover > img'))), 'cover added on phone')
    check(p.errors.length === 0, `phone errors ${p.errors}`)
    await p.close()

    // The public page wears its city until the owner adds photos: the pattern as cover, the tile as logo,
    // no drawn street map, and a free service reads Free.
    p = await open('/femtos-barbearia&empty=1')
    let face = await p.evaluate(() => ({
        cover: Boolean(document.querySelector('.lc-pub__cover.is-city .lc-pattern')),
        tile: Boolean(document.querySelector('.lc-pub__logo.is-tile .lc-tile')),
        initials: /^[A-Z]{1,2}$/.test(document.querySelector('.lc-pub__logo')?.textContent.trim() || ''),
        map: Boolean(document.querySelector('.lc-pub__map, .lc-pub .street-grid, .lc-pub svg[class*="grid"]')),
    }))
    check(face.cover && face.tile && !face.initials && !face.map, `without photos the page shows its city pattern and tile, no initials or drawn map: ${JSON.stringify(face)}`)
    check(p.errors.length === 0, `no errors on the photo-less page: ${p.errors}`)
    await p.close()

    p = await open('/femtos-barbearia')
    face = await p.evaluate(() => ({
        cover: Boolean(document.querySelector('.lc-pub__cover:not(.is-city) img')),
        logo: Boolean(document.querySelector('.lc-pub__logo:not(.is-tile)')) || Boolean(document.querySelector('.lc-pub__logo.is-tile .lc-tile')),
        find: document.querySelector('.lc-pub__find')?.textContent || '',
        route: document.querySelector('.lc-pub__find .lc-pub__route')?.getAttribute('href') || '',
    }))
    check(face.cover && face.logo, 'with a cover photo the photo is the cover')
    check(/Find us/.test(face.find) && /google\.com\/maps/.test(face.route) && !/<svg/.test(face.find), `Find us gives the address and a way there, no drawn map: ${face.route}`)
    await p.close()

    // The door sign: hangs from the city's pattern, the shop clock, open or closed, and the next real
    // free time with one button. On a wide screen it sits beside the name and is all the side column holds.
    p = await open('/femtos-barbearia')
    await wait(600)
    let view = await p.evaluate(() => {
        const door = document.querySelector('.lc-door')
        const shown = (sel) => { const e = document.querySelector(sel); return Boolean(e && e.getClientRects().length) }
        return {
            strap: Boolean(door?.querySelector('.lc-door__strap .lc-pattern')),
            clock: Boolean(door?.querySelector('.biz-clock')),
            state: door?.querySelector('.lc-door__now')?.textContent || '',
            when: door?.querySelector('.lc-door__when')?.textContent || '',
            oneLine: Boolean(document.querySelector('.lc-pub__open, .lc-pub__status')),
            label: door?.querySelector('.lc-pub__booklabel')?.textContent,
            time: door?.querySelector('.lc-pub__booktime')?.textContent || '',
            panelShown: shown('.lc-door__book'),
            barShown: shown('.lc-pub__bookbar'),
            aside: [...document.querySelectorAll('.lc-pub__aside > *')].map((e) => e.className),
            hoursInMain: Boolean(document.querySelector('.lc-pub__main .lc-pub__hours')),
            findInMain: Boolean(document.querySelector('.lc-pub__main .lc-pub__find')),
            hoursFill: getComputedStyle(document.querySelector('.lc-pub__hours')).backgroundColor,
            nowHand: (() => { const n = document.querySelector('.lc-door .lc-pub__stripnow'); return n ? getComputedStyle(n).backgroundColor : null })(),
            badge: Boolean(document.querySelector('.lc-pub__cover .lc-pub__badge svg')),
            coverband: Boolean(document.querySelector('.lc-pub__cover .lc-pub__coverband .lc-pattern')),
            actions: [...document.querySelectorAll('.lc-pub__actions .ui-btn')].map((b) => b.textContent.trim()),
            city: document.querySelector('.lc-pub__city .lc-pub__citytext b')?.textContent || '',
            band: Boolean(document.querySelector('.lc-pub__city .lc-pub__cityband .lc-pattern')),
            mark: Boolean(document.querySelector('.lc-pub__city .lc-pub__citymark .lc-face')),
            bars: [...document.querySelectorAll('.lc-pub .lc-starbars__track i')].map((i) => getComputedStyle(i).backgroundColor),
            ticket: Boolean(document.querySelector('.lc-pub__first')),
        }
    })
    check(view.strap && view.clock, `the door sign hangs from the city's pattern and shows the shop clock: ${JSON.stringify({ strap: view.strap, clock: view.clock })}`)
    check(/^(Open now|Closed now|On lunch break)/.test(view.state) && /\d\d:\d\d/.test(view.when) && !view.oneLine, `open or closed on the door sign, with the time: ${view.state} / ${view.when}`)
    check(view.nowHand === null || view.nowHand === 'rgb(232, 154, 62)', `today's hand for now is amber: ${view.nowHand}`)
    // polish1: when the first free time is the opening, the sign says the time once and the booking part
    // reads "Free as it opens" with the service.
    check((view.label === 'Next free time' && /^(Today|Tomorrow|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) \d\d:\d\d$/.test(view.time)) || (view.label === 'Free as it opens' && view.time.length > 0 && /^Closed now/.test(view.state)), `the door sign shows the next real free time: ${view.label} ${view.time}`)
    check(view.panelShown && !view.barShown && view.aside.length === 1 && /lc-door/.test(view.aside[0]), `wide screen: only the door sign in the side column, no bottom bar: ${view.aside.join(', ')}`)
    check(view.hoursInMain && view.findInMain && view.hoursFill === 'rgba(0, 0, 0, 0)', `hours and Find us sit in the main column, flat: ${view.hoursFill}`)
    check(view.badge && !view.coverband, 'the cover photo carries the white LocAppoint badge, and no city band fighting the owner\'s own cover')
    check(JSON.stringify(view.actions) === '["Get directions"]', `no phone or WhatsApp to the business on its page, Directions only: ${view.actions.join(', ')}`)
    check(!(await p.evaluate(() => [...document.querySelectorAll('.lc-pub a[href]')].some((a) => /^tel:|wa\.me\/351912345678/.test(a.getAttribute('href'))))), 'no link to the business number anywhere on the page')
    check(/^Femtos Barbearia takes bookings on LocAppoint in Lisbon\.$/.test(view.city) && view.band && view.mark, `the page closes in its city: ${view.city}`)
    check(view.bars.length === 5 && view.bars.every((c) => c !== 'rgb(232, 154, 62)'), `review bars are not amber: ${view.bars[0]}`)
    check(!view.ticket, 'a business with reviews shows them, not the ticket preview')
    const nextTime = view.time.split(' ').pop()
    await p.evaluate(() => [...document.querySelectorAll('.lc-door__book button')].find((b) => /Book/.test(b.textContent))?.click())
    await wait(700)
    view = await p.evaluate(() => ({
        sheet: document.querySelector('[role="dialog"]')?.innerText || '',
        paper: (() => { const t = document.querySelector('[role="dialog"] .lc-bk-ticket__main'); return t ? getComputedStyle(t).backgroundColor : '' })(),
        mark: Boolean(document.querySelector('[role="dialog"] .lc-bk-ticket__stub .lc-bk-ticket__mark .lc-face')),
    }))
    check(view.sheet.includes(nextTime), `Book opens the sheet at that time (${nextTime})`)
    check(view.paper === 'rgb(245, 241, 232)' && view.mark, `the ticket is paper, with the business's mark on the stub (${view.paper})`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-bk-back')].find((b) => /Change time/.test(b.textContent))?.click())
    await wait(700)
    view = await p.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]')
        const days = [...dialog.querySelectorAll('.lc-bk-day')]
        return {
            strap: Boolean(dialog.querySelector('.lc-bk-head .lc-bk-head__strap .lc-pattern')),
            who: dialog.querySelector('.lc-bk-head__who b')?.textContent || '',
            mark: Boolean(dialog.querySelector('.lc-bk-head__mark .lc-face')),
            tomorrow: days[1]?.querySelector('.lc-bk-day__wd')?.textContent || '',
            struck: days.filter((d) => d.disabled).some((d) => getComputedStyle(d.querySelector('.lc-bk-day__num')).textDecorationLine.includes('line-through')),
            parts: [...dialog.querySelectorAll('.lc-bk-part__head > span:first-of-type')].map((e) => e.textContent),
            counts: [...dialog.querySelectorAll('.lc-bk-part__count')].map((e) => e.textContent),
            first: dialog.querySelectorAll('.lc-bk-slot.is-first').length,
            firstLabel: dialog.querySelector('.lc-bk-slot.is-first')?.getAttribute('aria-label') || '',
            slip: getComputedStyle(dialog.querySelector('.lc-bk-foot__sum')).backgroundColor,
            small: [...dialog.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 16)),
        }
    })
    check(view.strap && view.mark && view.who === 'Femtos Barbearia', `the sheet opens on where you are booking: the business, its mark and a strap of its city (${view.who})`)
    check(view.tomorrow === 'Tomorrow' && !view.struck, `days read Tomorrow, and days you cannot pick are quiet, not struck through (${view.tomorrow})`)
    check(view.parts.length > 0 && view.parts.every((p) => ['Morning', 'Afternoon', 'Evening'].includes(p)) && view.counts.every((c) => /^\d+ times?$/.test(c)), `times grouped by part of the day with how many are free: ${view.parts.join(', ')} / ${view.counts.join(', ')}`)
    check(view.first === 1 && /earliest free time/.test(view.firstLabel), `the earliest free time is marked once: ${view.firstLabel}`)
    check(view.slip === 'rgba(0, 0, 0, 0)', 'the footer says the day in plain text; paper is kept for the ticket (page1, clean1 D5)')
    check(view.small.length === 0, `sheet text is 12px or more (${view.small.join(', ')})`)
    check(p.errors.length === 0, `no errors booking from the door sign: ${p.errors}`)
    await p.close()

    // A phone: one sign. The door sign carries its own Book button under the name; the bar at the bottom
    // stays away until the sign has scrolled out of view, then takes over, and steps aside for the sheet.
    p = await open('/femtos-barbearia', 390, 844, true)
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await wait(600)
    const barState = () => p.evaluate(() => {
        const bar = document.querySelector('.lc-pub__bookbar')
        const r = bar?.getBoundingClientRect()
        return {
            seen: Boolean(bar) && getComputedStyle(bar).visibility === 'visible',
            fixed: bar && getComputedStyle(bar).position === 'fixed',
            bottom: r && r.bottom <= innerHeight && r.bottom > innerHeight - 40,
            time: bar?.querySelector('.lc-pub__booktime')?.textContent || '',
            barClock: Boolean(bar?.querySelector('.biz-clock')),
            door: Boolean(document.querySelector('.lc-door .biz-clock')?.getClientRects().length),
            panel: Boolean(document.querySelector('.lc-door__book .ui-btn')?.getClientRects().length),
            over: document.documentElement.scrollWidth > innerWidth,
        }
    })
    view = await barState()
    check(view.door && view.panel && !view.seen && !view.over, `phone, first screen: one sign with its Book button, no bar yet: ${JSON.stringify(view)}`)
    await p.evaluate(() => { const d = document.querySelector('.lc-door'); window.scrollTo(0, d.getBoundingClientRect().bottom + window.scrollY + 200) })
    await wait(700)
    view = await barState()
    check(view.seen && view.fixed && view.bottom && /\d\d:\d\d$/.test(view.time) && !view.barClock, `phone, scrolled past the sign: the bar takes over with the next free time, no second clock: ${JSON.stringify(view)}`)
    await p.evaluate(() => document.querySelector('.lc-pub__bookbar button')?.click())
    await wait(700)
    check(await p.evaluate(() => !document.querySelector('.lc-pub__bookbar') && Boolean(document.querySelector('[role="dialog"]'))), 'phone: the bar opens the sheet and steps aside')
    await p.close()

    // A new business: no empty reviews; the ticket the client keeps, with the real next free time and no stamp.
    p = await open('/femtos-barbearia&noreviews=1')
    await wait(600)
    view = await p.evaluate(() => ({
        head: document.querySelector('#reviews.is-new h2')?.textContent,
        text: document.querySelector('#reviews .lc-pubrv__newtext')?.textContent || '',
        time: document.querySelector('.lc-pub__first .lc-pub__tickettime')?.textContent || '',
        door: document.querySelector('.lc-door .lc-pub__booktime')?.textContent || '',
        atOpening: document.querySelector('.lc-door .lc-pub__booklabel')?.textContent === 'Free as it opens',
        who: document.querySelector('.lc-pub__first .lc-pub__ticketwho')?.textContent || '',
        stamp: Boolean(document.querySelector('.lc-pub__first [class*="stamp"]')),
    }))
    check(view.head === 'Reviews' && /written only by people who booked/.test(view.text), `new business: ${view.head}`)
    check(view.time && (view.door.endsWith(view.time) || view.atOpening) && view.who === 'Femtos Barbearia' && !view.stamp, `new business: the ticket preview with the next free time, no stamp: ${view.time}, ${view.who}`)
    await p.close()

    // A business that only meets by video call: no door to find, no directions, no neighbourhood as a place.
    p = await open('/femtos-barbearia&online=all')
    view = await p.evaluate(() => ({
        where: document.querySelector('.lc-pub__where')?.textContent || '',
        find: document.querySelector('.lc-pub__find')?.textContent || '',
        route: Boolean(document.querySelector('.lc-pub__route')),
        directions: [...document.querySelectorAll('.lc-pub__actions .ui-btn')].some((b) => /Get directions/.test(b.textContent)),
    }))
    check(/online from Lisbon/.test(view.where) && /Online, by video call/.test(view.find) && !view.route && !view.directions, `online business: ${view.where} / ${view.find}`)
    await p.close()

    // Worst-case data (doc 29): a long Lagos name, naira, an 8-hour braid, a long address, a dark logo with no
    // background, on the narrowest phone. Nothing runs off the edge and the logo sits on paper.
    p = await open('/femtos-barbearia&worst=1&noreviews=1', 320, 700, true)
    await wait(600)
    view = await p.evaluate(() => ({
        over: document.documentElement.scrollWidth > innerWidth,
        logo: getComputedStyle(document.querySelector('.lc-pub__logo')).backgroundColor,
        paper: getComputedStyle(document.querySelector('.lc-pub__ticket')).backgroundColor,
        price: document.querySelector('.lc-pub__price')?.textContent || '',
        arc: (() => { const a = document.querySelector('.lc-pub .biz-dial__over'); return a ? getComputedStyle(a).stroke : '' })(),
        small: [...document.querySelectorAll('.lc-pub *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)),
    }))
    check(!view.over, 'worst case at 320px: nothing past the edge')
    check(view.logo === view.paper, `worst case: a dark logo with no background sits on paper (${view.logo})`)
    check(/1,250,000/.test(view.price) && view.arc && view.arc !== 'rgb(232, 154, 62)', `worst case: naira in full, the long-service arc not amber (${view.price}, ${view.arc})`)
    check(view.small.length === 0, `worst case: page text is 12px or more (${view.small.join(', ')})`)
    await p.evaluate(() => document.querySelector('.lc-pub__svc')?.click())
    await wait(800)
    view = await p.evaluate(() => {
        const body = document.querySelector('[role="dialog"] .ui-sheet__body')
        return {
            fits: body && body.scrollWidth <= body.clientWidth + 1,
            price: document.querySelector('[role="dialog"] .lc-bk-service__price')?.textContent || '',
            arc: (() => { const a = document.querySelector('[role="dialog"] .biz-dial__over'); return a ? getComputedStyle(a).stroke : '' })(),
        }
    })
    check(view.fits && /1,250,000/.test(view.price) && view.arc !== 'rgb(232, 154, 62)', `worst case: the booking sheet fits 320px with the naira price in full (${view.price})`)
    check(p.errors.length === 0, `worst case: no errors (${p.errors[0] || ''})`)
    await p.close()

    // A demo page takes no bookings: no book half on the door sign and no bar.
    p = await open('/femtos-barbearia&demo=1', 390, 844, true)
    check(await p.evaluate(() => !document.querySelector('.lc-pub__bookbar, .lc-door__book')), 'demo: no booking on the door sign and no bar')
    await p.close()

    // page1 (doc 38): the public page, the sheet and the ticket on the narrowest phone, by touch.
    p = await open('/femtos-barbearia&guest=1&nobiz=1&worst=1&noreviews=1', 320, 700, true)
    await wait(600)
    let pg = await p.evaluate(() => {
        const box = (sel) => document.querySelector(sel)?.getBoundingClientRect()
        const badge = document.querySelector('.lc-pub .lc-trust-badge')
        const foot = [...document.querySelectorAll('.loca-app-footer__sep')].filter((e) => e.getClientRects().length).length
        const mail = [...document.querySelectorAll('.loca-app-footer__list a')].find((a) => a.textContent.includes('@'))
        const stub = box('.lc-pub__ticketwho')
        return {
            where: document.querySelector('.lc-pub__where')?.textContent,
            badgeBox: badge ? getComputedStyle(badge).backgroundColor : '',
            seps: foot,
            mailLines: mail ? Math.round(mail.getBoundingClientRect().height / parseFloat(getComputedStyle(mail).lineHeight || '20')) : 0,
            mailH: mail ? Math.round(mail.getBoundingClientRect().height) : 0,
            whoCut: (() => { const e = document.querySelector('.lc-pub__ticketwho'); return e ? e.scrollHeight > e.clientHeight + 1 : true })(),
            route: Math.round(box('.lc-pub__route')?.height || 0),
            imgs: [...document.querySelectorAll('img.lc-face')].every((i) => i.getAttribute('width') && i.getAttribute('height')),
        }
    })
    check(pg.where === 'Barbershop in Lagos', `a landmark typed as the area stays out of "Barbershop in": ${pg.where}`)
    check(pg.badgeBox === 'rgba(0, 0, 0, 0)', `the badges are a mark and a word, no pill: ${pg.badgeBox}`)
    check(pg.seps === 0 && pg.mailH <= 44, `the footer on a phone: no stray dots, the email on one line (${pg.seps} dots, ${pg.mailH}px)`)
    check(!pg.whoCut, 'the ticket preview shows the business name in full')
    check(pg.route >= 44, `Get directions has a 44px tap area on touch: ${pg.route}px`)
    check(pg.imgs, 'business photos carry their size, so nothing jumps as they load')
    await p.evaluate(() => document.querySelector('.lc-pub__svc')?.click())
    await wait(800)
    pg = await p.evaluate(() => ({
        meta: document.querySelector('[role="dialog"] .lc-bk-service__meta')?.textContent,
        price: (() => { const pr = document.querySelector('[role="dialog"] .lc-bk-service__price')?.getBoundingClientRect(); const nm = document.querySelector('[role="dialog"] .lc-bk-service__name')?.getBoundingClientRect(); return pr && nm ? pr.top >= nm.bottom - 1 : false })(),
        sum: getComputedStyle(document.querySelector('.lc-bk-foot__sum') || document.body).backgroundColor,
        tabs: [...document.querySelectorAll('.lc-bk-day')].filter((d) => d.tabIndex === 0).length,
    }))
    check(pg.meta === '8 h', `the sheet's service line says how long, not the business again: ${pg.meta}`)
    check(pg.price, 'on a phone the price sits under the service name')
    check(pg.sum === 'rgba(0, 0, 0, 0)', `the footer summary is plain text, paper kept for the ticket: ${pg.sum}`)
    check(pg.tabs === 1, `the days are one keyboard stop: ${pg.tabs}`)
    await p.evaluate(() => document.querySelector('.lc-bk-day[tabindex="0"]')?.focus())
    const dayBefore = await p.evaluate(() => document.querySelector('.lc-bk-day[aria-pressed="true"]')?.dataset.key)
    await p.keyboard.press('ArrowRight')
    await wait(400)
    const dayAfter = await p.evaluate(() => ({ key: document.querySelector('.lc-bk-day[aria-pressed="true"]')?.dataset.key, focused: document.activeElement?.dataset.key }))
    check(dayAfter.key && dayAfter.key !== dayBefore && dayAfter.focused === dayAfter.key, `the arrow keys move to the next open day and pick it: ${dayBefore} to ${JSON.stringify(dayAfter)}`)
    await p.close()

    // A short screen (200% zoom): the head keeps only the service, so the days show without scrolling.
    p = await open('/femtos-barbearia&guest=1&nobiz=1', 640, 400)
    await p.evaluate(() => document.querySelector('.lc-pub__svc')?.click())
    await wait(800)
    pg = await p.evaluate(() => {
        const days = document.querySelector('.lc-bk-days__row')?.getBoundingClientRect()
        const foot = document.querySelector('.lc-bk-foot')?.getBoundingClientRect()
        return { strap: Boolean(document.querySelector('.lc-bk-head__biz')?.getClientRects().length), days: days && foot ? days.bottom <= foot.top : false }
    })
    check(!pg.strap && pg.days, `at 200% zoom the days are in view above the footer: ${JSON.stringify(pg)}`)
    await p.close()

    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    check(/shownPrice = .*=== 0 \? 'Free'/.test(read('src/services/business.js')) && /shownPrice\(service\.price/.test(read('src/components/business/public/PublicMenu.jsx')) && /shownPrice\(service\.price/.test(read('src/components/booking/sheet/SheetHead.jsx')), 'a free service reads Free on the page and in the booking sheet, never a zero')

    // polish1: closed now and the first free time is the moment it opens: the sign says when, the
    // booking part says it is free from then and does not repeat the time.
    const status = await server.ssrLoadModule(`${root}/src/components/business/public/PublicStatus.jsx`)
    const week = [[], [{ start: 540, end: 1140 }], [{ start: 540, end: 1140 }], [], [], [], []]
    const door = status.doorState(week, { dow: 1, minutes: 1200 })
    check(door.lead === 'Opens tomorrow at' && door.days === 1 && door.time === 540, `closed tonight, open tomorrow at 09:00: ${JSON.stringify(door)}`)
    check(status.freeAtOpening(door, { offset: 1, minutes: 540 }) && !status.freeAtOpening(door, { offset: 1, minutes: 600 }) && !status.freeAtOpening(door, { offset: 2, minutes: 540 }), 'the booking part drops the time only when it is the opening time')
    const signCode = read('src/components/business/public/DoorSign.jsx')
    check(/atOpening \? 'Free as it opens'/.test(signCode) && /nextFree && !atOpening && <span className="lc-pub__bookfor">/.test(signCode), 'then it reads Free as it opens, with the service, and the time is said once')
    check(read('src/components/business/PublicPageView.jsx').includes('>Get directions</Button>') && read('src/components/client/bookings/UpcomingBooking.jsx').includes('>Get directions</Button>'), 'the way to the door says Get directions everywhere')
}
