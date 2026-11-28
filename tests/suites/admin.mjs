// Admin: overview of the platform, businesses, bookings and people. Looking only, nothing changes.

export default async ({ browser, url, check }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (section, vw = 1272, vh = 900, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(`/admin-view/${section}`)}&guest=1${extra}`, { waitUntil: 'networkidle0' })
        await wait(700)
        return page
    }
    const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel)
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)
    const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

    // admin1: the frame. Sidebar groups with what is waiting, the command menu, G then a letter.
    const shell = async (section, vw = 1440, vh = 900, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(`/admin-shell/${section}`)}&guest=1${extra}`, { waitUntil: 'networkidle0' })
        await wait(900)
        return page
    }
    let p = await shell('overview')
    const side = await p.evaluate(() => ({
        groups: [...document.querySelectorAll('.admin-sidebar__group-label')].map((g) => g.textContent),
        items: [...document.querySelectorAll('.admin-sidebar__item')].map((b) => `${b.querySelector('.admin-sidebar__label').textContent}${b.querySelector('.admin-sidebar__count')?.textContent || ''}`),
        on: document.querySelector('.admin-sidebar__item[aria-current="page"]')?.textContent || '',
        email: document.querySelector('.admin-sidebar__name')?.textContent || '',
        soon: /Soon/.test(document.querySelector('.admin-sidebar')?.textContent || ''),
        upper: [...document.querySelectorAll('.admin-sidebar *, .admin-topbar *, .ap *')].some((e) => getComputedStyle(e).textTransform === 'uppercase'),
    }))
    check(side.groups.join(',') === 'Operations,Growth' && side.items.includes('Support3') && side.items.includes('Gallery review6') && side.items.includes('Blocks') && side.items.includes('App errors'), `sidebar groups, counts only where something waits: ${side.items.join(' | ')}`)
    check(side.on.startsWith('Overview') && side.email === 'Joseey John' && !side.soon, `the open section is marked, the staff member is shown by name, no dead items: ${side.on} ${side.email}`)
    // adminfix4: one grid. Every row 36 px; icons and labels share one left edge; the archive is in the
    // command menu, not the sidebar; the account row opens a menu with the email, the site and Sign out.
    const grid = await p.evaluate(() => {
        const rows = [...document.querySelectorAll('.admin-sidebar__item')]
        const lefts = (sel) => new Set(rows.map((r) => Math.round(r.querySelector(sel).getBoundingClientRect().left))).size
        return {
            heights: [...new Set(rows.map((r) => Math.round(r.getBoundingClientRect().height)))],
            icons: lefts('.admin-sidebar__icon'),
            labels: lefts('.admin-sidebar__label'),
            archive: /Site visits|Waitlist|Partnerships|Archive/.test(document.querySelector('.admin-sidebar').textContent),
            lines: [...document.querySelectorAll('.admin-sidebar__body *')].filter((e) => parseFloat(getComputedStyle(e).borderTopWidth) > 0).length,
        }
    })
    check(grid.heights.join() === '36' && grid.icons === 1 && grid.labels === 1, `every row 36 px, one edge for icons and one for labels: ${JSON.stringify(grid)}`)
    check(!grid.archive && grid.lines === 0, 'no archive and no dividing lines in the sections')
    await p.click('.admin-sidebar__me'); await wait(200)
    const acct = await p.evaluate(() => ({ items: [...document.querySelectorAll('.admin-sidebar__menu [role="menuitem"]')].map((m) => m.textContent.trim()), email: document.querySelector('.admin-sidebar__menu-email')?.textContent || '', focus: document.activeElement?.textContent.trim() || '' }))
    check(acct.items.join('|') === 'Open locappoint.com|Sign out' && acct.email === 'joseey.john@locappoint.com' && acct.focus === 'Open locappoint.com', `the account menu: ${JSON.stringify(acct)}`)
    await p.keyboard.press('Escape'); await wait(150)
    check(!(await p.evaluate(() => document.querySelector('.admin-sidebar__menu'))) && (await p.evaluate(() => document.activeElement?.classList.contains('admin-sidebar__me'))), 'Escape closes it and focus goes back')
    await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control'); await wait(200)
    await p.keyboard.type('waitlist'); await wait(150)
    check(!(await p.evaluate(() => [...document.querySelectorAll('.admin-cmd [role="option"]')].some((o) => /Waitlist|Partnerships|Site visits/.test(o.textContent)))), 'adminfix5: the archive is gone, from the command menu too')
    await p.keyboard.press('Escape'); await wait(150)
    check(!side.upper, 'nothing in capitals in the frame or the overview')
    await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control')
    await wait(200)
    const cmd = await p.evaluate(() => ({ open: Boolean(document.querySelector('.admin-cmd [role="dialog"]')), focus: document.activeElement?.className || '', opts: document.querySelectorAll('.admin-cmd [role="option"]').length }))
    check(cmd.open && /admin-cmd__input/.test(cmd.focus) && cmd.opts >= 15, `Ctrl K opens the menu with focus in it: ${JSON.stringify(cmd)}`)
    await p.keyboard.type('photo')
    await wait(150)
    const found = await p.evaluate(() => [...document.querySelectorAll('.admin-cmd [role="option"]')].map((o) => o.querySelector('.admin-cmd__label').textContent))
    check(found[0] === 'Gallery review', `typing finds the section by what it holds: ${found.join(', ')}`)
    await p.keyboard.press('Enter')
    await wait(500)
    check((await text(p, '#__admin')) === 'gallery' && !(await p.evaluate(() => document.querySelector('.admin-cmd'))) && (await text(p, '.admin-topbar__title')) === 'Gallery review', 'Enter goes there and closes the menu')
    await p.keyboard.press('g'); await p.keyboard.press('o')
    await wait(500)
    check((await text(p, '#__admin')) === 'overview', 'G then O goes back to the Overview')
    await p.keyboard.press('/')
    await wait(150)
    await p.keyboard.press('Escape')
    await wait(150)
    check(!(await p.evaluate(() => document.querySelector('.admin-cmd'))), '/ opens the menu and Escape closes it')

    // adminfix4: rows never shrink. On a short laptop the list scrolls, says so at its edge, and keeps
    // the section you are in in view.
    {
        for (const [w, h] of [[1280, 551], [1366, 630], [1536, 660], [1470, 830]]) {
            const lap = await shell('calls', w, h)
            const sb = await lap.evaluate(() => {
                const nav = document.querySelector('.admin-sidebar__body')
                const on = document.querySelector('.admin-sidebar__item[aria-current="page"]').getBoundingClientRect()
                const box = nav.getBoundingClientRect()
                const over = nav.scrollHeight - nav.clientHeight
                return { row: Math.round(document.querySelector('.admin-sidebar__item').getBoundingClientRect().height), seen: on.top >= box.top - 1 && on.bottom <= box.bottom + 1, edge: over > 0 ? /is-(up|down)/.test(nav.className) : !/is-(up|down)/.test(nav.className), wide: document.documentElement.scrollWidth > window.innerWidth }
            })
            check(sb.row === 36 && sb.seen && sb.edge && !sb.wide, `${w} x ${h}: 36 px rows, the open section in view, an edge only where it continues: ${JSON.stringify(sb)}`)
            await lap.close()
        }
        const anon = await shell('overview', 1440, 900, '&noname=1')
        check(await anon.evaluate(() => { const n = document.querySelector('.admin-sidebar__name'); return n.textContent === 'joseey.john@locappoint.com' && n.getBoundingClientRect().height < 40 }), 'with no name, the email shows and breaks only at the @')
        await anon.close()
        for (const [sec, q] of [['bookings', '&booking=ab1'], ['businesses', '&business=b3']]) {
            const pg = await shell(sec, 1280, 551, q)
            const fit = await pg.evaluate(() => { const c = document.querySelector('.al-card'); return c.querySelector('.al-table').scrollWidth <= c.clientWidth })
            check(fit, `${sec} at 1280 with the panel open: every column fits`)
            await pg.close()
        }
    }

    // admin1: the Overview. One period, every figure set against the one before.
    const ov = await p.evaluate(() => ({
        head: document.querySelector('.ap-head p')?.textContent || '',
        big: document.querySelector('.ap-bookings .ap-big')?.textContent || '',
        attention: [...document.querySelectorAll('.ap-attention .ap-list__title')].map((e) => e.textContent),
        metrics: [...document.querySelectorAll('.ap-metric')].map((m) => m.textContent),
        slow: document.querySelector('.ap-row--two .ap-table tbody tr')?.textContent || '',
        demand: [...document.querySelectorAll('.ap-row--two .ap-card:last-child tbody tr')].map((r) => r.textContent),
        stops: document.querySelector('#ap-h-stops')?.closest('section')?.textContent || '',
        value: document.querySelector('#ap-h-value')?.closest('section')?.textContent || '',
    }))
    check(/Portugal and Nigeria, demo business left out, updated \d\d:\d\d Lisbon time/.test(ov.head), `what the view covers and when: ${ov.head}`)
    check(/\+\d+%/.test(ov.big) && /from \d+/.test(ov.big), `bookings made with the change and the number before: ${ov.big}`)
    check(ov.attention[0] === 'Bookings waiting over 2 hours' && ov.attention[1] === 'Support tickets open' && ov.attention.length === 6, `what needs a person, most urgent first: ${ov.attention.join(' | ')}`)
    check(/3\.1%/.test(ov.metrics[0]) && /\+0\.4 pt/.test(ov.metrics[0]) && /38 min/.test(ov.metrics[1]) && /\u22126 min/.test(ov.metrics[1]) && /4\.0%/.test(ov.metrics[2]) && /Calls held164/.test(ov.metrics[3]) && /Nothing recorded/.test(ov.metrics[3]), `the four measures, each against before: ${ov.metrics.join(' || ')}`)
    check(/Adeola's Hair/.test(ov.slow) && /6 h 40 min/.test(ov.slow) && /4 h 5 min/.test(ov.slow), `slow to answer shows the wait and the usual: ${ov.slow}`)
    check(ov.demand.length === 4 && /Abuja/.test(ov.demand[1]) && /100%/.test(ov.demand[1]), `demand against what is live: ${ov.demand.join(' | ')}`)
    check(/23/.test(ov.stops) && /Numbers14/.test(ov.stops) && /never the words/.test(ov.stops), `contact kept in the chat, by kind: ${ov.stops.slice(0, 120)}`)
    check(/\u20a64,250,000/.test(ov.value) && /\u20ac2,140/.test(ov.value), 'booked value in naira and euros, apart')
    const first = (await rpcs(p, 'admin_pulse'))[0] || {}
    check(first.p_days === 30 && first.p_country === null, `opens on 30 days, both countries: ${JSON.stringify(first)}`)
    await p.evaluate(() => [...document.querySelectorAll('.ap-seg button')].find((b) => b.textContent === '7 days').click())
    await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('.ap-seg button')].find((b) => b.textContent === 'Nigeria').click())
    await wait(600)
    const last = (await rpcs(p, 'admin_pulse')).pop() || {}
    const addr = await p.evaluate(() => window.location.search)
    check(last.p_days === 7 && last.p_country === 'NG' && /period=7/.test(addr) && /country=NG/.test(addr), `period and country are asked for and kept in the address: ${addr}`)
    check(/Nigeria, demo business left out, updated \d\d:\d\d Lagos time/.test(await text(p, '.ap-head p')) && /against the 7 days before/.test(await text(p, '.ap-head__vs')), 'the head says Nigeria, Lagos time, 7 days')
    // The chart reads out any day by keyboard.
    await p.focus('.ap-chart')
    await p.keyboard.press('ArrowLeft')
    await wait(150)
    check(/This period\d+Before\d+/.test(await text(p, '.ap-chart__tip')), `the chart reads a day against the one before: ${await text(p, '.ap-chart__tip')}`)
    await p.evaluate(() => [...document.querySelectorAll('.ap-attention .ap-list__row')].find((b) => /Support tickets/.test(b.textContent)).click())
    await wait(700)
    check((await text(p, '#__admin')) === 'support', 'a row in Needs a person opens its section')
    check(p.errors.length === 0, `no page errors in the frame or the overview: ${p.errors.join(' | ')}`)
    await p.close()

    // A period opened from a link opens as it was left.
    p = await shell('overview', 1440, 900, '&period=90&country=PT')
    check((await rpcs(p, 'admin_pulse'))[0]?.p_days === 90 && (await rpcs(p, 'admin_pulse'))[0]?.p_country === 'PT' && await p.evaluate(() => document.querySelector('.ap-seg button[aria-pressed="true"]')?.textContent) === '90 days', 'a shared link opens the same period and country')
    await p.close()

    p = await shell('overview', 1440, 900, '&adminempty=1')
    const calm = await p.evaluate(() => ({ text: document.querySelector('.ap')?.textContent || '', chips: document.querySelectorAll('.ap-delta').length }))
    check(/All clear\. Nothing is waiting on us/.test(calm.text) && /Nobody tried to send/.test(calm.text) && /No business is keeping anyone waiting/.test(calm.text) && calm.chips === 0, `a new platform is calm: no alarms, no change chips on zeros (${calm.chips})`)
    await p.close()

    // Phones: the drawer, 44 px targets, Needs a person first, nothing sideways at 390 and 320.
    for (const [w, h] of [[390, 844], [320, 640]]) {
        p = await shell('overview', w, h)
        const r = await p.evaluate(() => {
            const att = document.querySelector('.ap-attention').getBoundingClientRect().top
            const bk = document.querySelector('.ap-bookings').getBoundingClientRect().top
            const small = [...document.querySelectorAll('.admin-topbar button, .ap-seg button, .ap-icon, .ap-list__row')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 42).map((b) => b.textContent || b.getAttribute('aria-label'))
            const tiny = [...document.querySelectorAll('.ap *, .admin-topbar *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.slice(0, 20))
            return { wide: document.documentElement.scrollWidth > window.innerWidth, first: att < bk, small, tiny }
        })
        check(!r.wide && r.first, `the overview fits ${w} and puts Needs a person first`)
        check(r.small.length === 0, `touch targets at ${w} are 44 px: ${r.small.join(', ')}`)
        check(r.tiny.length === 0, `no text under 12 px at ${w}: ${r.tiny.join(', ')}`)
        await p.evaluate(() => document.querySelector('.admin-topbar__menu').click())
        await wait(500)
        const d = await p.evaluate(() => ({ seen: getComputedStyle(document.querySelector('.admin-sidebar')).visibility === 'visible' && document.querySelector('.admin-sidebar').getBoundingClientRect().left >= 0, focus: document.activeElement?.getAttribute('aria-label') }))
        check(d.seen && d.focus === 'Close menu', `the menu opens as a drawer with focus on Close at ${w}`)
        await p.keyboard.press('Escape')
        await wait(500)
        check(await p.evaluate(() => getComputedStyle(document.querySelector('.admin-sidebar')).visibility === 'hidden' && document.activeElement?.getAttribute('aria-label') === 'Open menu'), `Escape closes it and focus goes back to the menu button at ${w}`)
        check(p.errors.length === 0, `no page errors at ${w}: ${p.errors.join(' | ')}`)
        await p.close()
    }

    // admin3: Businesses. Waiting first, the page meter, a panel with the story of one business.
    p = await shell('businesses')
    let rows = await p.evaluate(() => [...document.querySelectorAll('.al-table tbody tr')].map((r) => r.textContent))
    check(rows.length === 3 && /Lekki Cuts/.test(rows[0]) && /3, 6 h 40 min/.test(rows[0]) && /\+41%/.test(rows[0]) && rows.some((r) => /Nove Nails/.test(r) && /Setting up/.test(r) && /2\/6/.test(r)), `waiting first, with the page steps and the month against the one before: ${rows[0]?.slice(0, 120)}`)
    check((await rpcs(p, 'admin_businesses_list'))[0]?.p_sort === 'waiting', 'sorted in the database, waiting first')
    check(rows.some((r) => /Nove Nails/.test(r) && /2was 3/.test(r.replace(/\s/g, '').replace('2was3', '2was 3'))) || rows.some((r) => /Nove Nails/.test(r) && /was 3/.test(r)), 'small counts say what they were, not a percentage')
    check(!rows.some((r) => /Nove Nails/.test(r) && /%/.test(r)), 'no percentage on a count under ten')
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /Setting up/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_businesses_list')).pop()?.p_stage === 'setup' && /zstage=setup/.test(await p.evaluate(() => location.search)), 'a stage asks the server and goes in the address')
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /^All/.test(b.textContent)).click())
    await wait(500)
    await p.evaluate(() => document.querySelector('.al-table tbody tr').click())
    await wait(600)
    let panel = await text(p, '.al-panel')
    check(/3 bookings waiting, the oldest 6 h 40 min/.test(panel) && /9 alerts went out/.test(panel) && /Android app 1\.0\.5/.test(panel) && /Page, 5 of 6/.test(panel) && /2 reports from clients in 90 days/.test(panel), `the panel says what is waiting, who the owner is and how they come in: ${panel.slice(0, 160)}`)
    check(await p.evaluate(() => document.querySelector('.al-panel a[href^="https://wa.me/2348035550192"]') !== null) && /business=b3/.test(await p.evaluate(() => location.search)), 'WhatsApp the owner, and the open business is in the address')
    check(await p.evaluate(() => document.activeElement?.classList.contains('al-panel')), 'focus goes into the panel')
    await p.keyboard.press('j'); await wait(600)
    check(/business=b4/.test(await p.evaluate(() => location.search)) && /Barbearia do Bolhao/.test(await text(p, '.al-panel')), 'J opens the next business in the panel')
    await p.keyboard.press('Escape'); await wait(400)
    check(!(await p.evaluate(() => document.querySelector('.al-panel'))) && !/business=/.test(await p.evaluate(() => location.search)), 'Escape closes the panel')
    await p.evaluate(() => [...document.querySelectorAll('.al-table tbody tr')][0].click()); await wait(500)
    // adminfix1: the panel header is its own band, the controls are one group, actions are named icons.
    const band = await p.evaluate(() => {
        const bandEl = document.querySelector('.al-panel__band')
        const bodyEl = document.querySelector('.al-panel__body')
        return {
            title: bandEl?.querySelector('h2')?.textContent || '',
            bg: [getComputedStyle(bandEl).backgroundColor, getComputedStyle(bodyEl).backgroundColor, getComputedStyle(document.querySelector('.al-panel')).backgroundColor],
            ctl: [...document.querySelectorAll('.al-ctl .al-ib')].map((b) => b.getAttribute('aria-label')),
            pos: document.querySelector('.al-pos')?.textContent || '',
            foot: [...document.querySelectorAll('.al-panel__foot .al-ib')].map((b) => b.getAttribute('aria-label')),
            words: [...document.querySelectorAll('.al-panel__foot .al-ib, .al-ctl .al-ib')].some((b) => b.textContent.trim()),
            bar: getComputedStyle(bodyEl).scrollbarWidth,
        }
    })
    check(band.title === 'Lekki Cuts' && band.bg[0] !== band.bg[2], `the panel title sits in its own raised band: ${JSON.stringify(band.bg)}`)
    check(band.ctl.join('|') === 'Previous (K)|Next (J)|Close (Esc)' && band.pos === '1 of 3', `the controls are one group with where you are: ${band.ctl.join(', ')} ${band.pos}`)
    check(band.foot.join('|') === 'WhatsApp the owner|Call the owner|Email the owner|Their bookings|Public page' && !band.words, `the panel's actions are named icons: ${band.foot.join(', ')}`)
    check(band.bar === 'none', 'the panel body shows no scrollbar')
    const tip = await p.evaluate(() => { const b = document.querySelector('.al-ctl .al-ib:last-child'); b.focus(); return getComputedStyle(b, '::after').content })
    check(/Close \(Esc\)/.test(tip), `a control says what it does on focus: ${tip}`)
    await p.evaluate(() => document.activeElement.blur())
    await p.evaluate(() => document.querySelector('.al-panel__foot [aria-label="Their bookings"]').click()); await wait(900)
    check((await text(p, '#__admin')) === 'bookings' && (await rpcs(p, 'admin_bookings_list')).some((a) => a.p_search === 'Lekki Cuts'), 'Their bookings opens Bookings for that business')
    check(p.errors.length === 0, `no page errors on businesses: ${p.errors.join(' | ')}`)
    await p.close()

    // admin3: Bookings. Status pills with counts, chips, client contacts, the wait, the whole story.
    p = await shell('bookings')
    check(/63 match, 26 coming up/.test(await text(p, '.al-head p')) && (await p.evaluate(() => document.querySelectorAll('.al-table tbody tr').length)) === 50, 'bookings come 50 a page, with counts')
    check(/1 to 50 of 63/.test(await text(p, '.al-pager')), 'and say where you are')
    await p.evaluate(() => [...document.querySelectorAll('.al-pager button')].find((b) => /Next/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_bookings_list')).some((a) => a.p_offset === 50), 'Next asks the server for the next 50')
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /No-show/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_bookings_list')).pop()?.p_status === 'no_show' && /bstatus=no_show/.test(await p.evaluate(() => location.search)), 'a status filter starts again and goes in the address')
    await p.evaluate(() => [...document.querySelectorAll('.al-chip__btn')].find((b) => /Country/.test(b.textContent)).click())
    await wait(200)
    await p.evaluate(() => [...document.querySelectorAll('.al-menu__item')].find((b) => /Nigeria/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_bookings_list')).pop()?.p_country === 'NG' && /CountryNigeria/.test((await text(p, '.al-bar')).replace(/\s/g, '')), 'a chip filter shows what is chosen and asks the server')
    await p.evaluate(() => document.querySelector('.al-chip__x').click())
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /^All/.test(b.textContent)).click())
    await p.type('.al-search input', '0803')
    await wait(900)
    check((await rpcs(p, 'admin_bookings_list')).some((a) => a.p_search === '0803'), 'search by phone is done on the server, after typing stops')
    await p.close()

    p = await shell('bookings', 1440, 900, '&booking=ab1')
    panel = await text(p, '.al-panel')
    check(/Waiting for the business/.test(panel) && /\+234 803 123 4501/.test(panel) && /c1@mail\.com/.test(panel) && /Staff only/.test(panel), 'a link opens the booking with the client contacts, marked staff only')
    check(/Asked the business to confirm, by WhatsApp, failed/.test(panel) && /Still waiting/.test(panel), 'what happened, alert by alert, and that it is still waiting')
    check(/held back 2 sends: 1 number, 1 handle/.test(panel) && !/He never/.test(panel), 'the chat as counts only, with the held-back sends')
    check(await p.evaluate(() => document.querySelector('.al-panel a[href="?ticket=st1#support"]') !== null), 'a report on the booking links to its ticket')
    check(await p.evaluate(() => document.querySelector('.al-table tr.is-open')?.textContent.includes('Client 1')), 'the open booking is marked in the list')
    await p.evaluate(() => [...document.querySelectorAll('.al-panel .al-link')].find((b) => /Lekki Cuts/.test(b.textContent)).click()); await wait(900)
    check((await text(p, '#__admin')) === 'businesses' && /business=b3/.test(await p.evaluate(() => location.search)) && /Lekki Cuts/.test(await text(p, '.al-panel')), 'the business in a booking opens in Businesses')
    check(p.errors.length === 0, `no page errors on bookings: ${p.errors.join(' | ')}`)
    await p.close()

    // admin3: Ctrl K finds businesses, bookings and people, and opens them.
    p = await shell('overview')
    await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control')
    await p.keyboard.type('client 1')
    await wait(800)
    const groups = await p.evaluate(() => [...document.querySelectorAll('.admin-cmd__group')].map((g) => g.textContent))
    check(groups.includes('Bookings') && (await rpcs(p, 'admin_find')).some((a) => a.p_q === 'client 1'), `search asks the server and shows bookings: ${groups.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.admin-cmd [role="option"]')].find((o) => /Client 1,/.test(o.textContent)).click())
    await wait(900)
    const opened = await p.evaluate(() => [document.getElementById('__admin')?.textContent, location.search, Boolean(document.querySelector('.al-panel'))])
    check(opened[0] === 'bookings' && /booking=ab1(&|$)/.test(opened[1]) && opened[2], `choosing a booking opens it in Bookings: ${JSON.stringify(opened)}`)
    await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control')
    await p.keyboard.type('lekki')
    await wait(800)
    check(await p.evaluate(() => document.querySelector('.admin-cmd__input')?.value) === 'lekki', 'the first letter typed into the menu is kept')
    await p.keyboard.press('Enter')
    await wait(900)
    check((await text(p, '#__admin')) === 'businesses' && /Lekki Cuts/.test(await text(p, '.al-panel')), 'Enter on a business opens it')
    await p.close()

    // Phones: rows are blocks, the panel is a page with a way back, nothing sideways, 44 px.
    for (const [sec, extra] of [['bookings', '&booking=ab1'], ['businesses', '&business=b3'], ['reliability', '&relmore=1&rel=b1'], ['errors', '&err=g1'], ['whatsapp', '&wa=351911222333'], ['people', '&person=u2'], ['verification', '&ver=b1'], ['blocks', '&blk=bk1'], ['demand', `&place=${encodeURIComponent('lagos|Ibadan')}`]]) {
        for (const [w, h] of [[390, 844], [320, 640]]) {
            p = await shell(sec, w, h)
            const list = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > window.innerWidth, head: document.querySelector('.al-table thead') ? getComputedStyle(document.querySelector('.al-table thead')).display : 'none' }))
            check(!list.wide && list.head === 'none', `${sec} at ${w}: rows as blocks, nothing sideways`)
            await p.close()
            p = await shell(sec, w, h, extra)
            const r = await p.evaluate(() => {
                const pan = document.querySelector('.al-panel').getBoundingClientRect()
                return {
                    full: Math.round(pan.width) === window.innerWidth,
                    back: Boolean(document.querySelector('.al-panel__back')?.offsetParent),
                    wide: document.documentElement.scrollWidth > window.innerWidth,
                    small: [...document.querySelectorAll('.al-panel button, .al-panel a.ui-btn--dense, .al-panel a.al-ib')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 42 && !b.classList.contains('al-link')).map((b) => b.textContent || b.getAttribute('aria-label')),
                    tiny: [...document.querySelectorAll('.al-panel *')].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length,
                }
            })
            check(r.full && r.back && !r.wide, `${sec} panel at ${w} is a page with a way back`)
            check(r.small.length === 0 && r.tiny === 0, `${sec} panel at ${w}: 44 px targets, nothing under 12 px: ${r.small.join(', ')} ${r.tiny}`)
            await p.evaluate(() => document.querySelector('.al-panel__back').click()); await wait(400)
            check(!(await p.evaluate(() => document.querySelector('.al-panel'))), `${sec} back closes it at ${w}`)
            check(p.errors.length === 0, `no page errors on ${sec} at ${w}: ${p.errors.join(' | ')}`)
            await p.close()
        }
    }

    // admin4: Calls and chat. In the menu, counts against the period before, nothing anyone said,
    // a business row opens that business, and it fits a 13 inch laptop and a phone.
    p = await shell('calls', 1280, 551)
    const cc = await p.evaluate(() => ({
        menu: [...document.querySelectorAll('.admin-sidebar a, .admin-sidebar button')].some((b) => /Calls and chat/.test(b.textContent)),
        title: document.querySelector('.ap-head h2')?.textContent || '',
        held: document.querySelector('#cc-h-calls')?.closest('section')?.textContent || '',
        missed: document.querySelector('.cc-missed')?.textContent || '',
        free: document.querySelector('#cc-h-free')?.closest('section')?.textContent || '',
        answer: document.querySelector('#cc-h-answer')?.closest('section')?.textContent || '',
        stops: document.querySelector('#cc-h-stops')?.closest('section')?.textContent || '',
        privacy: document.querySelector('.cc-private')?.textContent || '',
        rows: [...document.querySelectorAll('.cc-table tbody tr')].map((r) => r.textContent),
        chart: Boolean(document.querySelector('#cc-h-calls')?.closest('section')?.querySelector('svg')),
        wide: document.documentElement.scrollWidth > innerWidth,
        clipped: (() => { const card = document.querySelector('.cc-table')?.closest('.ap-card').getBoundingClientRect(); return [...document.querySelectorAll('.cc-table th')].filter((t) => t.offsetParent).some((t) => t.getBoundingClientRect().right > card.right + 1) })(),
        all: document.querySelector('.cc')?.textContent || '',
    }))
    check(cc.menu && cc.title === 'Calls and chat', 'Calls and chat is in the menu and opens')
    check(/18/.test(cc.held) && /\+64%/.test(cc.held) && /from 11/.test(cc.held) && cc.chart && /With video\s*12/.test(cc.held), `calls held against before, with a chart and video: ${cc.held.slice(0, 120)}`)
    check(/The client waited.*2/.test(cc.missed) && /The business waited.*1/.test(cc.missed) && /Nobody came.*3/.test(cc.missed), `calls that did not connect, by who waited: ${cc.missed}`)
    check(/4 of 9 booked something paid after, 44%/.test(cc.free), `free first calls and what they led to: ${cc.free}`)
    check(/38 min/.test(cc.answer) && /29 of 35/.test(cc.answer) && /Before: 20 of 27, 74%/.test(cc.answer), `businesses answering in chat: ${cc.answer}`)
    check(/Phone numbers4/.test(cc.stops.replace(/\s+(?=\d)/g, '')) && /from 9/.test(cc.stops), `contact held back, by kind: ${cc.stops}`)
    check(/shared with us in a report1/.test(cc.privacy.replace(/\s+(?=\d)/g, '')) && /every read is logged/.test(cc.privacy), 'privacy: shared chats and reads, counted')
    check(cc.rows.length === 3 && /Trimline/.test(cc.rows[0]) && /2 left waiting/.test(cc.rows[0]) && /3 h 10 min/.test(cc.rows[0]), `businesses, most activity first: ${cc.rows[0]}`)
    check(!cc.wide && !cc.clipped, 'it fits 1280 x 551 with nothing cut on the right')
    check(!/NaN|undefined|\.\.\./.test(cc.all), 'no NaN, no undefined, no dots')
    await p.evaluate(() => [...document.querySelectorAll('.ap-seg button')].find((b) => b.textContent === '7 days')?.click()); await wait(500)
    check((await rpcs(p, 'admin_calls_chat')).some((a) => a.p_days === 7), 'the period goes to the server')
    await p.evaluate(() => document.querySelector('.cc-table tbody tr')?.click()); await wait(900)
    check((await text(p, '#__admin')) === 'businesses' && /business=b3/.test(await p.evaluate(() => window.location.search)), 'a business row opens that business')
    check(p.errors.length === 0, `no page errors on calls and chat: ${p.errors.join(' | ')}`)
    await p.close()
    p = await shell('calls', 1440, 900, '&callsquiet=1')
    check(/Every call connected/.test(await text(p, '.cc-missed')) && /No calls or chats in this period/.test(await text(p, '.cc')), 'a quiet period says so instead of zeros everywhere')
    await p.close()
    p = await shell('calls', 390, 844)
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.ap-seg button, .ap-icon')].every((b) => b.getBoundingClientRect().height >= 42)), 'calls and chat fits a phone, with big enough buttons')
    check(p.errors.length === 0, `no page errors on calls and chat at 390: ${p.errors.join(' | ')}`)
    await p.close()

    // adminfix5: People on the list and panel. Sorted and counted in the database; the panel says who
    // someone is to us; nothing on the list changes data.
    p = await open('people', 1440, 900)
    const ppl = await p.evaluate(() => ({
        rows: [...document.querySelectorAll('.al-table--people tbody tr')].map((r) => r.textContent),
        pills: [...document.querySelectorAll('.al-pills button')].map((b) => b.textContent),
        head: document.querySelector('.al-head p')?.textContent || '',
    }))
    check(ppl.rows.some((r) => /Miles Farra/.test(r) && /Staff/.test(r) && /Email, Google/.test(r) && /Android 1\.0\.7/.test(r) && /notifications on/.test(r)), `people show how they sign in and their app: ${ppl.rows[0]}`)
    check(ppl.rows.some((r) => /Ana Ferreira/.test(r) && /Client/.test(r) && /Website only/.test(r)), 'clients on the website say so')
    check(ppl.pills.join('|') === 'Everyone2|Owners1|Clients1|Phone app1|Staff1' && /2 accounts, 2 new in 30 days/.test(ppl.head), `who, with counts: ${ppl.pills.join(', ')} ${ppl.head}`)
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /Owners/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_people_list')).some((a) => a.p_type === 'business'), 'owners filter asks the database for owners')
    await p.evaluate(() => { const el = document.querySelector('.al-sort select'); el.value = 'last_in'; el.dispatchEvent(new Event('change', { bubbles: true })) })
    await wait(500)
    check((await rpcs(p, 'admin_people_list')).some((a) => a.p_sort === 'last_in') && /psort=last_in/.test(await p.evaluate(() => window.location.search)), 'sorted in the database, and the sort is in the address')
    check(!(await p.evaluate(() => document.querySelector('.al-table--people button, .al-table--people input'))), 'nothing on the list can change data')
    await p.close()
    p = await open('people', 1440, 900, '&person=u2')
    const person = await p.evaluate(() => ({
        title: document.querySelector('.al-panel__title h2')?.textContent || '',
        text: document.querySelector('.al-panel')?.textContent || '',
        foot: [...document.querySelectorAll('.al-panel__foot .al-ib')].map((b) => b.getAttribute('aria-label')),
    }))
    check(person.title === 'Ana Ferreira' && /Blocked by 1 business/.test(person.text) && /Femtos Barbearia/.test(person.text) && /No-show/.test(person.text) && /Email not confirmed/.test(person.text), `a person's panel: bookings, a block, how they sign in: ${person.text.slice(0, 300)}`)
    check(person.foot.join('|') === 'Email them|Their bookings', `ways to reach them and their bookings: ${person.foot.join(', ')}`)
    await p.evaluate(() => document.querySelector('.al-panel__foot [aria-label="Their bookings"]').click()); await wait(300)
    check(/bq=ana%40mail\.pt/.test(await p.evaluate(() => window.location.search)), 'Their bookings opens Bookings searched for them')
    check(p.errors.length === 0, `no page errors on People: ${p.errors.join(' | ')}`)
    await p.close()

    for (const s of ['overview', 'people']) {
        p = await open(s, 390, 844)
        check(await fits(p), `${s} fits a phone`)
        check(p.errors.length === 0, `no page errors on ${s} at 390: ${p.errors.join(' | ')}`)
        await p.close()
    }

    // adminfix5: App errors. The panel's title is set like code and breaks after punctuation; the
    // position reads in numbers; Last seen is a date that fits its box.
    p = await open('errors', 1280, 800, '&err=g1')
    const errp = await p.evaluate(() => {
        const h = document.querySelector('.al-panel__title h2.er-title')
        const cs = h ? getComputedStyle(h) : {}
        const kp = [...document.querySelectorAll('.al-kpis > div')].map((d) => ({ h: Math.round(d.querySelector('b').getBoundingClientRect().height), t: d.textContent }))
        return { size: cs.fontSize, weight: cs.fontWeight, wbr: h ? h.querySelectorAll('wbr').length : 0, pos: document.querySelector('.al-pos')?.textContent || '', kp }
    })
    check(errp.size === '13px' && Number(errp.weight) <= 500 && errp.wbr > 0, `the error title: 13 px, not bold, breaks after punctuation: ${JSON.stringify(errp)}`)
    check(/^\d+ of \d+$/.test(errp.pos), `where you are, in numbers: ${errp.pos}`)
    check(errp.kp.every((k) => k.h <= 24), `each figure sits on one line: ${JSON.stringify(errp.kp)}`)
    check(p.errors.length === 0, `no page errors on App errors: ${p.errors.join(' | ')}`)
    await p.close()

    // Demand (doc 35, adminfix5): four figures, then four lists; a place opens its words and waiting list.
    p = await open('demand', 1440, 900)
    const kp = await p.evaluate(() => [...document.querySelectorAll('.rv-kpis4 > div')].map((c) => c.textContent))
    check(/Searches42/.test(kp[0]) && /Website 30, WhatsApp 12/.test(kp[0]) && /Found something to book71%/.test(kp[1]) && /Found nobody7/.test(kp[2]) && /17% of searches/.test(kp[2]) && /Asked to be told2/.test(kp[3]) && /about 2 places/.test(kp[3]), `the four numbers: ${JSON.stringify(kp)}`)
    const pills = await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].map((b) => b.textContent))
    check(pills.join('|') === 'Nobody there7|No time that fit5|From abroad5|Tell me when2', `four lists with counts: ${pills.join(', ')}`)
    const placeRows = await p.evaluate(() => [...document.querySelectorAll('.al-table--dem tbody tr')].map((r) => ({ text: r.textContent, tile: r.querySelector('.lc-pattern')?.getAttribute('class') || '' })))
    check(placeRows.length === 3 && /Ibadan, Lagos/.test(placeRows[0].text) && /lash tech/.test(placeRows[0].text) && placeRows[0].tile.includes('lc-pattern--adire') && placeRows[1].tile.includes('lc-pattern--minho') && placeRows[2].tile.includes('lc-pattern--uli'), `places to sign up from, each in its world: ${JSON.stringify(placeRows)}`)
    await p.evaluate(() => document.querySelector('.al-table--dem tbody tr').click())
    await wait(600)
    const detail = await p.evaluate(() => ({ text: document.querySelector('.al-panel')?.textContent || '', words: [...document.querySelectorAll('.rv-bars li')].map((w) => w.textContent), find: document.querySelector('.al-panel__foot a')?.getAttribute('href') || '' }))
    check(detail.words.join('|') === 'lash tech3|lashes bodija1' && /Waiting to be told, 1/.test(detail.text) && /tola@x\.ng/.test(detail.text) && /Saturday/.test(detail.text), `a place opened: the words and the waiting list: ${detail.text.slice(0, 300)}`)
    check(/google\.com\/maps\/search\/lash%20tech%20Ibadan/.test(detail.find) && /place=lagos/.test(await p.evaluate(() => window.location.search)), `a search for businesses there, and the place in the address: ${detail.find}`)
    const place = (await rpcs(p, 'admin_demand_place')).pop() || {}
    check(place.p_market === 'lagos' && place.p_zone === 'Ibadan' && place.p_days === 30, `asked for that place: ${JSON.stringify(place)}`)
    const view = async (label) => { await p.evaluate((l) => [...document.querySelectorAll('.al-pills button')].find((b) => b.textContent.startsWith(l)).click(), label); await wait(300); return p.evaluate(() => document.querySelector('.al-card').textContent) }
    const nt = await view('No time')
    check(/haircutLagosBooked out for 3 weeks3/.test(nt) && /braidsLagosFree, but not when asked2/.test(nt) && !(await p.$('.al-panel')), `no time that fit, with why, and the place closed: ${nt.slice(0, 200)}`)
    const ab = await view('From abroad')
    check(/Kenya/.test(ab) && /Mostly Lagos/.test(ab) && /Mostly Lisbon/.test(ab), 'countries we are not in, and where they searched')
    const told = await view('Tell me when')
    check(/\+254712345678/.test(told) && /ana@x\.pt/.test(told) && /LocAppoint in their country/.test(told), 'the Tell me when contacts are listed')
    const before = (await rpcs(p, 'admin_demand')).length
    await p.evaluate(() => { const el = document.querySelector('.al-sort select'); el.value = '7'; el.dispatchEvent(new Event('change', { bubbles: true })) })
    await wait(500)
    const asked = await rpcs(p, 'admin_demand')
    check(asked.length === before + 1 && asked.pop().p_days === 7, 'the period can be changed')
    check(p.errors.length === 0, `no page errors on Demand: ${p.errors.join(' | ')}`)
    await p.close()
    p = await open('demand', 390, 844)
    check(await fits(p), 'Demand fits a phone')
    await p.close()

    // traffic1: visits to the public site, counted without cookies, judged by the bookings they bring.
    p = await open('traffic', 1440, 900)
    const tr = await p.evaluate(() => ({
        big: document.querySelector('.ap-bookings .ap-big')?.textContent || '',
        facts: [...document.querySelectorAll('.ap-sources > div')].map((d) => d.textContent),
        funnel: document.querySelector('.tr-funnel')?.textContent || '',
        from: [...document.querySelectorAll('#tr-h-from ~ * .tr-ranked li, [aria-labelledby="tr-h-from"] .tr-ranked li')].map((l) => l.textContent),
        sections: [...document.querySelectorAll('[aria-labelledby="tr-h-sections"] .tr-ranked li')].map((l) => l.textContent),
        rows: [...document.querySelectorAll('.tr-table tbody tr')].map((r) => r.textContent),
        meta: document.querySelector('[aria-labelledby="tr-h-from"] .ap-card__meta')?.textContent || '',
    }))
    check(/^1,240/.test(tr.big) && /from 980/.test(tr.big), `visits against the period before: ${tr.big}`)
    check(tr.facts.some((f) => /Pages a visit2\.8/.test(f)) && tr.facts.some((f) => /On a phone75%/.test(f)) && tr.facts.some((f) => /Visitors, counted daily1,100/.test(f)), `pages a visit, phones, daily visitors: ${tr.facts.join(' | ')}`)
    check(/38/.test(tr.funnel) && /520 of 1,240 visits opened a business page, 42%/.test(tr.funnel) && /38 of 520 of those booked, 7%/.test(tr.funnel), `from visit to booking: ${tr.funnel}`)
    check(tr.from.some((l) => /Search enginesGoogle500/.test(l)) && tr.from.some((l) => /AI assistantsChatGPT, Perplexity80/.test(l)) && /80 from AI assistants/.test(tr.meta), `sources as people think of them, AI kept apart: ${tr.from.join(' | ')}`)
    check(tr.sections[0]?.startsWith('Business pages') && tr.sections.some((l) => /^Blog300New/.test(l)), `sections, new ones included: ${tr.sections.join(' | ')}`)
    check(/\/blog\/how-to-choose-a-barber-in-lisbon/.test(tr.rows.join(' ')) && tr.rows.some((r) => /^\/Home900/.test(r)), `pages most seen: ${tr.rows[0]}`)
    await p.evaluate(() => [...document.querySelectorAll('.al-pills button')].find((b) => /start/.test(b.textContent)).click()); await wait(300)
    const starts = await p.evaluate(() => [...document.querySelectorAll('.tr-table tbody tr')].map((r) => r.querySelector('.tr-path').textContent))
    check(starts[0] === '/' && starts[1] === '/femtos-barbearia' && !starts.includes('/legal/privacy') && /tlist=landing/.test(await p.evaluate(() => window.location.search)), `where visits start, and the view is in the address: ${starts.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.ap-seg button')].find((b) => b.textContent === 'Nigeria').click()); await wait(400)
    check((await rpcs(p, 'admin_traffic')).some((a) => a.p_country === 'NG' && a.p_days === 30), 'visitor country goes to the database')
    check(p.errors.length === 0, `no page errors on Traffic: ${p.errors.join(' | ')}`)
    await p.close()
    p = await open('traffic', 390, 844)
    check(await fits(p), 'Traffic fits a phone')
    await p.close()

    // The site counts itself: a visit with its source, each page, then the business page and the booking,
    // credited to where the visit landed. Private screens are never counted.
    const site = await browser.newPage()
    site.errors = []
    site.on('pageerror', (e) => site.errors.push(e.message))
    await site.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
    await site.goto(`${url}/?path=${encodeURIComponent('/femtos-barbearia')}&guest=1&nobiz=1&sitecount=1&utm_source=chatgpt.com`, { waitUntil: 'networkidle0' })
    await wait(1500)
    const counted = await rpcs(site, 'site_count')
    check(counted.some((a) => a.p_kind === 'visit' && a.p_path === '/femtos-barbearia' && a.p_source === 'chatgpt' && a.p_device === 'mobile'), `a visit from ChatGPT is counted on the page it landed on: ${JSON.stringify(counted[0] || {})}`)
    check(counted.filter((a) => a.p_kind === 'view').length === 1 && counted.some((a) => a.p_kind === 'business' && a.p_path === '/femtos-barbearia'), `its page and the business page, once each: ${counted.map((a) => a.p_kind).join(', ')}`)
    check(!counted.some((a) => /portal|admin|\/b\//.test(a.p_path)), 'nothing private is counted')
    await site.close()
    p = await open('traffic', 1440, 900)
    check((await rpcs(p, 'site_count')).length === 0, 'the test browser is not counted unless asked, so neither are bots that say who they are')
    await p.close()
}
