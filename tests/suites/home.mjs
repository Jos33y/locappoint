// home2 (doc 43): the front page speaks to both sides of a booking: a search for clients, a door for
// owners, the ticket torn in two, 0% on new clients, two arched doors. The owner story (formerly the
// home page) lives on /for-business: the problem then the fix, two ways in, prices in the picked
// country's money, amber kept for the booking, the commission sum, the one scroll moment folding the
// chat into a ticket. Pricing has its own page, and /businesses is now /explore.

import fs from 'node:fs'
import path from 'node:path'

const SETUP = 'https://wa.me/2348068007905'

export default async ({ browser, url, check, root }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (city, vw = 1272, vh = 800, reduced = false, langs = null, route = '/for-business', extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.evaluateOnNewDocument((c) => { try { localStorage.setItem('lc.city', c) } catch { /* private mode */ } }, city)
        if (langs) {
            await page.evaluateOnNewDocument((l) => {
                Object.defineProperty(navigator, 'languages', { get: () => l })
                Object.defineProperty(navigator, 'language', { get: () => l[0] })
            }, langs)
        }
        if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1272 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}&guest=1&nobiz=1&city=${city}${extra}`, { waitUntil: 'networkidle0' })
        await page.waitForSelector('.lc-home-hero, .lc-front, .lc-home-head', { timeout: 15000 }).catch(() => {})
        await wait(1800)
        return page
    }

    // The front page, for both sides.
    let p = await open('porto', 1272, 800, false, null, '/')
    const ftext = await p.evaluate(() => document.querySelector('.lc-home main')?.innerText || '')
    const fh1 = await p.evaluate(() => document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim())
    check(fh1 === 'Free at 15:30. Booked at 15:31.', `the front page speaks to both sides: ${fh1}`)
    check(/Live in Portugal and Nigeria/.test(ftext), 'it says the two countries, Portugal first')
    check(!/[—–]/.test(ftext) && !/\bSoon\b/.test(ftext), 'no long dashes and no Soon tags')
    const doors = await p.evaluate(() => ({
        owner: document.querySelector('.lc-front__owner')?.getAttribute('href'),
        sides: [...document.querySelectorAll('.lc-sides__go')].map((a) => [a.textContent.trim(), a.getAttribute('href')]),
        zero: document.querySelector('.lc-zero__link')?.getAttribute('href'),
        board: [...document.querySelectorAll('.lc-front-board__row')].map((r) => r.classList.contains('is-booked')),
        flaps: document.querySelectorAll('.lc-front-board__rows li:first-child .lc-front-flaps__cell').length,
        stamp: Boolean(document.querySelector('.lc-front__ticket .lc-home-ticket__stamp')),
        countries: [...document.querySelectorAll('.lc-home-city h3')].map((h) => h.textContent),
    }))
    check(doors.owner === '/for-business', `an owner has a door from the first screen: ${doors.owner}`)
    check(JSON.stringify(doors.sides) === JSON.stringify([['Explore free times', '/explore'], ['LocAppoint for business', '/for-business']]), `each half of the ticket ends in its own page: ${JSON.stringify(doors.sides)}`)
    check(doors.zero === '/for-business#commission' && /0%/.test(await p.evaluate(() => document.querySelector('#lc-zero-title').textContent)) && /20 to 30%/.test(ftext), 'the 0% on new clients, against 20 to 30%, links to the sum')
    check(doors.board.length === 5 && doors.board.filter(Boolean).length === 1 && doors.flaps === 4 && doors.stamp && /€18/.test(ftext), `the board of free times in euro, one booked, kept as a ticket: ${JSON.stringify(doors.board)}`)
    check(doors.countries.join() === 'Portugal,Nigeria', `Portugal comes first: ${doors.countries.join()}`)
    check(!/No commission, ever|commission-free|no fees, ever/i.test(ftext), 'no promise of no commission ever: a small fee on paid bookings is coming')
    const famber = await p.evaluate(() => {
        const signal = getComputedStyle(document.documentElement).getPropertyValue('--signal').trim()
        const probe = document.createElement('i')
        probe.style.color = signal
        document.body.appendChild(probe)
        const want = getComputedStyle(probe).color
        probe.remove()
        return [...document.querySelectorAll('.lc-home main *')]
            .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).color === want)
            .map((e) => (e.closest('h1') ? 'h1' : e.className || e.tagName))
    })
    check(famber.length === 1 && famber[0] === 'h1', `amber text only on Booked at 15:31: ${famber.join(', ')}`)
    // home3: four ways in, joining one day; each door a world with a sign, Portugal's worlds here.
    const lower = await p.evaluate(() => ({
        ways: [...document.querySelectorAll('.lc-ways__card h3')].map((h) => h.textContent),
        day: Boolean(document.querySelector('.lc-ways__day .lc-home-ring')),
        doors: [...document.querySelectorAll('.lc-doors__door')].map((d) => d.querySelector('.lc-doors__art')?.getAttribute('class').match(/lc-pattern--(\w+)/)[1]),
        wa: [...document.querySelectorAll('.lc-doors__door a')].some((a) => /Book on WhatsApp/.test(a.textContent)),
        disc: Math.round(document.querySelector('.lc-front__disc')?.getBoundingClientRect().width || 0),
    }))
    const forClients = await p.evaluate(() => [...document.querySelectorAll('.lc-before .lc-before__title')].map((h) => h.textContent))
    check(forClients.join() === 'See the work,Read real reviews,Check the badges,Talk inside the booking' && await p.evaluate(() => document.querySelectorAll('.lc-before .lc-feat-art *').length > 40), `clients are told what they can check before they book: ${forClients.join(', ')}`)
    check(lower.ways.length === 4 && lower.day, `four ways in, joining one day: ${lower.ways.join(', ')}`)
    check(lower.doors.length === 2 && lower.doors[0] !== lower.doors[1] && lower.doors.every((w) => ['azulejo', 'calcada', 'minho', 'arraiolos'].includes(w)), `two doors in two of Portugal's worlds: ${lower.doors.join(', ')}`)
    check(!lower.wa, 'no WhatsApp door until the booking number is on')
    check(lower.disc >= 40, `the country discs are big enough to read: ${lower.disc}px`)

    // The client's search opens Explore with the words, and Explore searches them.
    await p.type('#lc-front-q', 'nails')
    await p.click('.lc-front__ask button')
    await wait(1500)
    const went = await p.evaluate(() => ({ path: window.__path, search: window.__search, typed: document.querySelector('.lc-eng input[type="search"], .lc-eng input')?.value }))
    check(went.path === '/explore' && went.search === '?q=nails' && went.typed === 'nails', `the front page search lands on Explore with the words in: ${JSON.stringify(went)}`)
    check(!p.errors.length, `no script errors on the front page: ${p.errors.join(' | ')}`)
    await p.close()

    p = await open('lagos', 1272, 800, false, null, '/', '&wabook=1')
    const fwa = await p.evaluate(() => [...document.querySelectorAll('.lc-doors__door a')].find((a) => /Book on WhatsApp/.test(a.textContent))?.getAttribute('href') || '')
    check(fwa.startsWith('https://wa.me/15556461337'), `with the number on, a client can book by WhatsApp from the door: ${fwa}`)
    const flagos = await p.evaluate(() => document.querySelector('.lc-home main')?.innerText || '')
    check(/₦25,000/.test(flagos) && !/€/.test(flagos), 'Lagos sees the board in naira')
    await p.close()

    // board1: real free times once there are five, each opening its booking; until then the sample,
    // under a header that claims no day, each row a search on Explore.
    p = await open('porto', 1272, 800, false, null, '/', '&board=5')
    let board = await p.evaluate(() => ({
        title: document.querySelector('.lc-front-board__title')?.textContent,
        rows: [...document.querySelectorAll('.lc-front-board__row')].map((a) => [a.querySelector('b').textContent, a.getAttribute('href'), a.classList.contains('is-booked')]),
        tomorrow: document.querySelectorAll('.lc-front-board__what span')[3]?.textContent,
    }))
    check(board.title === 'Next free times' && board.rows.length === 5 && board.rows[0][1] === '/femtos-barbearia?book=s0.2026-11-26.1630' && board.rows.every((r) => !r[2]), `five live times, each opening its booking, none marked booked: ${JSON.stringify(board)}`)
    check(board.tomorrow === 'Baixa, tomorrow', `a time tomorrow says so: ${board.tomorrow}`)
    await p.close()
    p = await open('porto', 1272, 800, false, null, '/', '&board=3')
    board = await p.evaluate(() => ({
        title: document.querySelector('.lc-front-board__title')?.textContent,
        first: document.querySelector('.lc-front-board__row')?.getAttribute('href'),
        sizes: [...document.querySelectorAll('.lc-front-board__row')].map((a) => Math.round(a.getBoundingClientRect().height)),
    }))
    check(board.title === 'Free times near you' && board.first === '/explore?q=Skin%20fade', `too few live times: the sample, no day claimed, rows open Explore: ${JSON.stringify(board)}`)
    check(board.sizes.every((h) => h >= 44), `every row is easy to tap: ${board.sizes.join(', ')}`)
    await p.close()

    // Old addresses: /businesses keeps its words on the way to /explore, /#pricing goes to /pricing.
    p = await open('porto', 1272, 800, false, null, '/businesses?q=braids')
    check(await p.evaluate(() => window.__path === '/explore' && window.__search === '?q=braids'), '/businesses moved to /explore with the words searched')
    await p.close()
    p = await open('porto', 1272, 800, false, null, '/#pricing')
    check(await p.evaluate(() => window.__path === '/pricing' && document.querySelector('h1')?.textContent === 'Free until your clients pay online'), 'an old link to the receipt opens the Pricing page')
    await p.close()

    // home4: everything a business gets, grouped, every feature with its own drawing.
    p = await open('porto', 1440, 900, false, null, '/for-business')
    const wall = await p.evaluate(() => [...document.querySelectorAll('.lc-feat')].map((g) => ({
        group: g.querySelector('h3')?.textContent,
        items: [...g.querySelectorAll('.lc-feat__card')].map((c) => ({ title: c.querySelector('h4')?.textContent, drawn: c.querySelectorAll('.lc-feat-art *').length })),
        lonely: (() => {
            const rows = new Map()
            g.querySelectorAll('.lc-feat__card').forEach((c) => { const t = Math.round(c.getBoundingClientRect().top); rows.set(t, (rows.get(t) || 0) + c.getBoundingClientRect().width) })
            const full = g.querySelector('.lc-feat__grid').getBoundingClientRect().width
            return [...rows.values()].some((w) => w < full * 0.9)
        })(),
    })))
    check(wall.map((g) => g.group).join() === 'Get found,Get booked,Run your day,Keep your clients', `the features, by what they do: ${wall.map((g) => g.group).join(', ')}`)
    const titles = wall.flatMap((g) => g.items.map((i) => i.title))
    check(['Your work, in a gallery', 'Reviews after every visit', 'Verified and Reliable', 'Chat inside the booking', 'Calls and online sessions', 'Paid ahead in Nigeria', 'Extras on any service', 'Your team', 'Know your clients', 'Book again in one tap', 'Insights in money', 'Invite other owners'].every((t) => titles.includes(t)), `what we built is named: ${titles.length} features`)
    check(wall.every((g) => g.items.every((i) => i.drawn > 6)), 'every feature has its own drawing')
    check(wall.every((g) => !g.lonely), `no card is left alone on a row: ${JSON.stringify(wall.map((g) => g.lonely))}`)
    check(/pay ahead/.test(await p.evaluate(() => document.querySelector('.lc-home-city.is-ng')?.textContent || '')), 'Nigeria says clients pay ahead')
    await p.close()

    // The commission sum: the owner's own numbers, against ours.
    p = await open('porto', 390, 844, false, null, '/pricing')
    const sum = async () => p.evaluate(() => [...document.querySelectorAll('.lc-cost__sum')].map((b) => b.firstChild.textContent))
    check(JSON.stringify(await sum()) === JSON.stringify(['€40', '€60', 'Not published', '€0']), `at €20 and 10 new clients: ${JSON.stringify(await sum())}`)
    await p.evaluate(() => {
        const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }
        set(document.querySelector('.lc-cost__money input'), '30')
        set(document.querySelector('.lc-cost__field input[type="range"]'), '20')
    })
    await wait(300)
    check(JSON.stringify(await sum()) === JSON.stringify(['€120', '€180', 'Not published', '€0']) && /€2,160 a year/.test(await p.evaluate(() => document.querySelector('.lc-cost__note').textContent)), `the sum follows the owner's numbers: ${JSON.stringify(await sum())}`)
    check(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'the sum fits a phone')
    const named = await p.evaluate(() => ({ names: [...document.querySelectorAll('.lc-cost__label b')].map((b) => b.textContent), sources: [...document.querySelectorAll('.lc-cost__sources a')].map((a) => a.hostname), checked: document.querySelector('.lc-cost__sources span')?.textContent }))
    check(named.names.join() === 'Fresha,Booksy,Treatwell,LocAppoint' && named.sources.join() === 'www.fresha.com,biz.booksy.com,www.treatwell.es' && /checked November 2026/.test(named.checked), `the competitors are named, each with its own page and the date checked: ${JSON.stringify(named)}`)
    await p.close()

    p = await open('porto')
    const text = await p.evaluate(() => document.querySelector('.lc-home main')?.innerText || '')
    const h1 = await p.evaluate(() => document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim())
    check(h1 === 'Get found. Get booked.', `the business page speaks to owners: ${h1}`)
    check(/in Portugal and Nigeria/.test(text) && !/Porto, Lisbon and Lagos/.test(text), 'geo1: it names the two countries, not three cities')
    check(/Sound familiar\?/.test(text) && /Then the chair fills itself\./.test(text), 'it names the problem, then the fix')
    check(!/first ten|Cohort 1|\d+\s*\/\s*\d+\s*live|ten minutes|trial|\bSoon\b/i.test(text), 'no business counts, timing claims, trial wording or Soon tags')
    check(!/[\u2014\u2013]/.test(text), 'no long dashes on the page')
    check((text.match(/Free during the beta/g) || []).length <= 2, 'free during the beta is said where it matters, not everywhere')
    const actions = await p.evaluate(() => [...document.querySelectorAll('.lc-home-actions')].map((a) => [...a.querySelectorAll('a, button')].map((b) => ({ text: b.textContent.trim(), href: b.getAttribute('href'), target: b.getAttribute('target') }))))
    check(actions.length === 2 && actions.every((a) => a[0].text === 'Get your booking page' && a[1].text === 'Set it up with us'), `two ways in, the same wording top and bottom: ${JSON.stringify(actions.map((a) => a.map((b) => b.text)))}`)
    const wa = actions[0]?.[1]
    check(wa?.href?.startsWith(SETUP) && /in Portugal\./.test(decodeURIComponent(wa.href)) && wa.target === '_blank', `Set it up with us opens WhatsApp with the country in the message: ${wa?.href}`)
    check(!/Browse businesses/.test(text), 'owners are not sent to the business list from the page body')
    check(/€0/.test(text) && /€18/.test(text), 'Porto prices are in euro')
    check(/Booking on WhatsApp/.test(text), 'booking on WhatsApp is listed as working')

    // Amber is for the booking: the second headline line and the stamp, nothing else in text.
    const amber = await p.evaluate(() => {
        const signal = getComputedStyle(document.documentElement).getPropertyValue('--signal').trim()
        const probe = document.createElement('i')
        probe.style.color = signal
        document.body.appendChild(probe)
        const want = getComputedStyle(probe).color
        probe.remove()
        return [...document.querySelectorAll('.lc-home main *')]
            .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).color === want)
            .map((e) => (e.closest('h1') ? 'h1' : e.className || e.tagName))
    })
    check(amber.length === 1 && amber[0] === 'h1', `amber text only on Get booked: ${amber.join(', ')}`)

    // The visitor's country is marked of the two, each in its four worlds.
    const cities = await p.evaluate(() => [...document.querySelectorAll('.lc-home-city')].map((c) => ({ name: c.querySelector('h3')?.textContent, picked: c.classList.contains('is-picked'), worlds: [...c.querySelectorAll('.lc-home-city__cover .lc-pattern')].map((w) => w.getAttribute('class').match(/lc-pattern--(\w+)/)[1]) })))
    check(cities.length === 2 && cities.filter((c) => c.picked).map((c) => c.name).join() === 'Portugal', `two countries, Portugal marked: ${JSON.stringify(cities)}`)
    check(cities[0]?.worlds.join() === 'azulejo,calcada,minho,arraiolos' && cities[1]?.worlds.join() === 'adire,uli,arewa,benin', `each country wears its four worlds, Portugal first: ${JSON.stringify(cities.map((c) => c.worlds))}`)

    // The notification never covers the owner's greeting.
    const cover = await p.evaluate(() => {
        const a = document.querySelector('.lc-home-phone__alert')?.getBoundingClientRect()
        const g = document.querySelector('.lc-home-phone__hello')?.getBoundingClientRect()
        return !!a && !!g && (a.bottom <= g.top || a.top >= g.bottom)
    })
    check(cover, 'the new-booking notification leaves the greeting readable')
    check(!p.errors.length, `no script errors: ${p.errors.join(' | ')}`)

    // The scroll moment: the chat is shown first, and folds into a ticket once scrolled to.
    const before = await p.evaluate(() => document.querySelector('.lc-home-fold')?.classList.contains('is-folded'))
    await p.evaluate(() => { const e = document.querySelector('.lc-home-fold'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight * 0.15) })
    await wait(1200)
    const after = await p.evaluate(() => {
        const fold = document.querySelector('.lc-home-fold')
        const op = (s) => Number(getComputedStyle(fold.querySelector(s)).opacity)
        return { folded: fold.classList.contains('is-folded'), ticket: op('.lc-home-fold__booked'), stamp: op('.lc-home-ticket__stamp'), chat: op('.lc-home-msg') }
    })
    check(before === false && after.folded && after.ticket === 1 && after.stamp === 1 && after.chat === 0, `the chat folds into a confirmed ticket on scroll: ${JSON.stringify({ before, ...after })}`)
    await p.evaluate(() => window.scrollTo(0, 0))
    await wait(900)
    check(await p.evaluate(() => !document.querySelector('.lc-home-fold').classList.contains('is-folded')), 'and unfolds when scrolled back')
    await p.close()

    p = await open('porto', 390, 844, true)
    await p.evaluate(() => { const e = document.querySelector('.lc-home-fold'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight * 0.15) })
    await wait(900)
    const calm = await p.evaluate(() => {
        const t = getComputedStyle(document.querySelector('.lc-home-fold__booked')).transform
        return { folded: document.querySelector('.lc-home-fold').classList.contains('is-folded'), still: t === 'none' }
    })
    check(calm.folded && calm.still, 'with reduced motion the ticket fades in without moving')
    await p.close()

    // The header: one link per side, then Pricing and the app.
    p = await open('porto', 390, 844, false, null, '/')
    const nav = await p.evaluate(() => [...document.querySelectorAll('.loca-app-header__navlink')].map((a) => [a.textContent.trim(), a.getAttribute('href')]))
    check(JSON.stringify(nav) === JSON.stringify([['Explore', '/explore'], ['For business', '/for-business'], ['Pricing', '/pricing'], ['Get the app', '/app']]), `the header links are Explore, For business, Pricing and Get the app: ${JSON.stringify(nav)}`)
    // The country disc never touches the name: at least 6px between them, at every phone width.
    for (const w of [320, 360, 390, 430]) {
        await p.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true })
        await wait(200)
        const gap = await p.evaluate(() => {
            const disc = document.querySelector('.loca-app-header__city .lc-country__disc')?.getBoundingClientRect()
            const label = [...document.querySelectorAll('.loca-app-header__city .ui-picker-trigger *')].find((e) => e.children.length === 0 && /Portugal|Nigeria/.test(e.textContent))?.getBoundingClientRect()
            return disc && label ? Math.round(label.left - disc.right) : null
        })
        check(gap !== null && gap >= 6, `${w}px: the country disc stands clear of its name: ${gap}px`)
    }
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
    await wait(200)
    // On a phone the bar keeps the mark, the city and the menu; sign-in and language are in the menu.
    const seen = (sel) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.textContent.trim()), sel)
    const bar = await seen('.loca-app-header__actions button')
    check(!bar.includes('Get started') && !bar.includes('Sign in'), `the phone bar has no sign-up buttons: ${bar.join(', ')}`)
    await p.click('.loca-app-header__menu-btn')
    await wait(300)
    const menu = await seen('.loca-app-header__drawer a, .loca-app-header__drawer button')
    const sizes = await p.evaluate(() => [...document.querySelectorAll('.loca-app-header__drawer a, .loca-app-header__drawer button')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => Math.round(e.getBoundingClientRect().height)))
    check(['Explore', 'For business', 'Pricing', 'Get the app', 'Sign in', 'Get started'].every((x) => menu.includes(x)) && sizes.every((h) => h >= 44), `the menu holds the links, language and sign-in, all easy to tap: ${menu.join(', ')} / ${sizes.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.loca-app-header__navlink')].find((a) => a.textContent.trim() === 'Pricing').click())
    await wait(2500)
    const landed = await p.evaluate(() => {
        const title = document.querySelector('#lc-home-price')
        const box = title?.getBoundingClientRect()
        const bar = document.querySelector('.loca-app-header').getBoundingClientRect()
        return { path: window.__path, h1: title?.tagName, below: box && box.top >= bar.bottom }
    })
    check(landed.path === '/pricing' && landed.h1 === 'H1' && landed.below, `Pricing is its own page, the receipt its heading: ${JSON.stringify(landed)}`)
    await p.close()

    // Only English is live: a Portuguese phone gets the English header, and Portuguese is not offered.
    p = await open('lisbon', 1272, 800, false, ['pt-PT', 'pt'])
    const pt = await p.evaluate(() => ({ links: [...document.querySelectorAll('.loca-app-header__navlink')].map((a) => a.textContent.trim()).join(), code: document.querySelector('.loca-app-header__bar-only .language-code')?.textContent }))
    await p.click('.loca-app-header__bar-only .language-btn')
    await wait(200)
    const offered = await p.evaluate(() => [...document.querySelectorAll('.language-option')].map((o) => o.textContent.trim()))
    check(pt.links === 'Explore,For business,Pricing,Get the app' && pt.code === 'EN' && offered.join() === 'English', `a Portuguese phone still gets English, and only English is offered: ${JSON.stringify({ ...pt, offered })}`)
    await p.close()

    p = await open('lagos')
    const lagos = await p.evaluate(() => document.querySelector('.lc-home main')?.innerText || '')
    check(/₦0/.test(lagos) && /₦25,000/.test(lagos) && !/€/.test(lagos), 'Lagos prices are in naira, with no euro left over')
    check(/Get found in Nigeria\./.test(lagos), 'the closer follows the picked country')
    check(await p.evaluate(() => /Nigeria/.test(decodeURIComponent(document.querySelector('.lc-home-actions a').href))), 'the WhatsApp message names Nigeria')
    await p.close()

    for (const [vw, vh] of [[320, 640], [390, 844], [820, 1180], [1272, 588], [1920, 1080]]) {
        p = await open('lisbon', vw, vh)
        const fit = await p.evaluate(() => {
            const inside = (inner, outer) => {
                const a = document.querySelector(inner)?.getBoundingClientRect()
                const b = document.querySelector(outer)?.getBoundingClientRect()
                return !!a && !!b && a.left >= b.left - 0.5 && a.right <= b.right + 0.5
            }
            const sel = '.lc-home main h1, .lc-home main h2, .lc-home main h3, .lc-home main p, .lc-home main li, .lc-home main span, .lc-home main b, .lc-home main a, .lc-home main dt, .lc-home main dd'
            const tiny = [...document.querySelectorAll(sel)].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className)
            const names = [...document.querySelectorAll('.lc-home-city__name')].map((n) => Math.round(n.getBoundingClientRect().top))
            return {
                overflow: document.documentElement.scrollWidth > innerWidth,
                ticket: inside('.lc-home-fold__ticket', '.lc-home-fold'),
                phone: inside('.lc-home-phone__screen', '.lc-home-hero__world'),
                tiny,
                names,
                wide: innerWidth >= 820,
            }
        })
        check(!fit.overflow, `${vw}px: nothing runs off the side`)
        check(fit.ticket && fit.phone, `${vw}px: the ticket and the phone stay inside their panels`)
        check(!fit.tiny.length, `${vw}px: no text under 12px: ${[...new Set(fit.tiny)].join(', ')}`)
        if (fit.wide) check(new Set(fit.names).size === 1, `${vw}px: the three city names line up: ${fit.names.join(', ')}`)
        await p.close()
    }

    // The front page and Pricing fit every screen: nothing off the side, no text under 12px, every
    // link and button easy to tap, the footer's eight worlds Portugal first.
    for (const route of ['/', '/pricing', '/for-business']) {
        for (const [vw, vh] of [[320, 640], [390, 844], [820, 1180], [1272, 588], [1920, 1080]]) {
            p = await open('lisbon', vw, vh, false, null, route)
            const fit = await p.evaluate(() => {
                const sel = '.lc-home main h1, .lc-home main h2, .lc-home main h3, .lc-home main p, .lc-home main li, .lc-home main span, .lc-home main b, .lc-home main a, .lc-home main dt, .lc-home main dd, .loca-app-footer a, .loca-app-footer span'
                const tiny = [...document.querySelectorAll(sel)].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className)
                const small = [...document.querySelectorAll('.lc-home main a, .lc-home main button, .lc-home main input, .loca-app-footer a')]
                    .filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44).map((e) => e.className || e.textContent.trim())
                const board = document.querySelector('.lc-front-board')?.getBoundingClientRect()
                return {
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    tiny,
                    small,
                    board: !board || (board.left >= 0 && board.right <= innerWidth),
                    worlds: [...document.querySelectorAll('.loca-app-footer__worlds .lc-pattern')].map((w) => w.getAttribute('class').match(/lc-pattern--(\w+)/)[1]).join(),
                }
            })
            check(!fit.overflow && fit.board, `${route} at ${vw}px: nothing runs off the side`)
            check(!fit.tiny.length, `${route} at ${vw}px: no text under 12px: ${[...new Set(fit.tiny)].join(', ')}`)
            check(!fit.small.length, `${route} at ${vw}px: every link and button is 44px or taller: ${[...new Set(fit.small)].join(', ')}`)
            if (vw === 390) check(fit.worlds === 'azulejo,calcada,minho,arraiolos,adire,uli,arewa,benin', `the footer wears both countries, Portugal first: ${fit.worlds}`)
            await p.close()
        }
    }

    // The header fits every phone and tablet width, signed in (Dashboard as its icon on phones) or not,
    // in both countries, with the disc clear of the country name.
    {
        const bad = []
        for (const signed of [true, false]) {
            for (const c of ['porto', 'lagos']) {
                const hp = await browser.newPage()
                await hp.goto(`${url}/?path=${encodeURIComponent('/')}&city=${c}${signed ? '' : '&guest=1&nobiz=1'}`, { waitUntil: 'networkidle0' })
                for (const w of [320, 360, 375, 390, 414, 430, 460, 480, 540, 600, 820, 1024]) {
                    await hp.setViewport({ width: w, height: 844 })
                    await wait(150)
                    const r = await hp.evaluate(() => {
                        const d = document.querySelector('.loca-app-header__city .lc-country__disc')?.getBoundingClientRect()
                        const l = [...document.querySelectorAll('.loca-app-header__city .ui-picker-trigger *')].find((e) => e.children.length === 0 && /Portugal|Nigeria/.test(e.textContent))?.getBoundingClientRect()
                        return { over: document.documentElement.scrollWidth > innerWidth, gap: d && l ? Math.round(l.left - d.right) : 99 }
                    })
                    if (r.over || r.gap < 6) bad.push(`${signed ? 'signed in' : 'visitor'} ${c} ${w}px ${JSON.stringify(r)}`)
                }
                await hp.close()
            }
        }
        check(bad.length === 0, `the header fits every width, signed in or not: ${bad.join('; ')}`)
    }

    // name1: the brand is LocAppoint everywhere people read it. Kept as registered or as Meta approved:
    // the company name (Locappoint Technologies Ltd) and the bodies of approved WhatsApp templates.
    const walk = (dir, out = []) => {
        for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
            const rel = path.join(dir, e.name)
            if (e.isDirectory()) { if (e.name !== 'node_modules') walk(rel, out) } else if (/\.(jsx?|mjs|ts|css|xml)$/.test(e.name)) out.push(rel)
        }
        return out
    }
    const old = ['src', 'server', 'supabase/functions', 'android/app/src/main/res'].filter((d) => fs.existsSync(path.join(root, d))).flatMap((d) => walk(d))
        .flatMap((f) => read(f.split(path.sep).join('/')).split('\n').map((line, i) => [f, i + 1, line]))
        .filter(([, , line]) => /Locappoint(?! Technologies)/.test(line) && !/^\s*body: '/.test(line))
        .map(([f, n]) => `${f}:${n}`)
    check(old.length === 0, `the brand reads LocAppoint everywhere: ${old.slice(0, 8).join(', ')}`)

    // Speed: fonts as woff2 through the build, and a manifest for the server's preload tags.
    const tokens = read('src/styles/tokens.css')
    const fonts = [...tokens.matchAll(/url\('\.\.\/assets\/fonts\/(Switzer-\w+\.woff2)'\)/g)].map((m) => m[1])
    check(fonts.length === 4 && !/\.otf/.test(tokens) && fonts.every((f) => fs.existsSync(path.join(root, 'src', 'assets', 'fonts', f))), 'Switzer loads as woff2 from the build, all four weights')
    check(/manifest:\s*true/.test(read('vite.config.js')), 'the build writes the manifest the server reads')
    check(!fs.existsSync(path.join(root, 'src', 'pages', 'app', 'home', 'BuiltFor.jsx')), 'the old category grid is gone')
    check(/supportedLngs:\s*\['en'\]/.test(read('src/i18n.js')) && /code: 'pt'[^}]*live: false/.test(read('src/components/common/LanguageSwitcher.jsx')), 'Portuguese stays off in both places until its translation ships')
}
