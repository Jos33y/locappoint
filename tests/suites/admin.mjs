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
        items: [...document.querySelectorAll('.admin-sidebar__item')].map((b) => b.textContent.trim()),
        on: document.querySelector('.admin-sidebar__item[aria-current="page"]')?.textContent || '',
        email: document.querySelector('.admin-sidebar__email')?.textContent || '',
        soon: /Soon/.test(document.querySelector('.admin-sidebar')?.textContent || ''),
        upper: [...document.querySelectorAll('.admin-sidebar *, .admin-topbar *, .ap *')].some((e) => getComputedStyle(e).textTransform === 'uppercase'),
    }))
    check(side.groups.join(',') === 'Operations,Growth,System,Archive' && side.items.includes('Support3') && side.items.includes('Gallery review6') && side.items.includes('Blocks'), `sidebar groups, counts only where something waits: ${side.items.join(' | ')}`)
    check(side.on === 'Overview' && side.email === 'joseey.john@locappoint.com' && !side.soon, `the open section is marked, the staff member is shown, no dead items: ${side.on} ${side.email}`)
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
    check(/Nigeria and Portugal, demo business left out, updated \d\d:\d\d Lisbon time/.test(ov.head), `what the view covers and when: ${ov.head}`)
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

    // Businesses
    p = await open('businesses')
    let rows = await p.evaluate(() => [...document.querySelectorAll('.adm-table tbody tr')].map((r) => r.textContent))
    check(rows.length === 3 && rows.some((r) => /Nove Nails/.test(r) && /Setting up/.test(r) && /2\/4/.test(r)), 'each business shows its stage and how ready its page is')
    await p.evaluate(() => [...document.querySelectorAll('.adm-chip')].find((b) => /Setting up/.test(b.textContent)).click())
    await wait(200)
    rows = await p.evaluate(() => [...document.querySelectorAll('.adm-table tbody tr')].map((r) => r.textContent))
    check(rows.length === 1 && /Nove Nails/.test(rows[0]), 'filtering to setting up leaves those only')
    await p.evaluate(() => document.querySelector('.adm-table tbody tr').click())
    await wait(200)
    check(/Still missing\s*Logo, Description/.test(await text(p, '.adm-detail')) && await p.evaluate(() => document.querySelector('.adm-detail a')?.getAttribute('href') === '/nove-nails'), 'opening a business says what its page still needs, with a link to it')
    await p.evaluate(() => [...document.querySelectorAll('.adm-chip')].find((b) => /^All/.test(b.textContent)).click())
    await p.type('.adm-search input', 'lagos')
    await wait(200)
    rows = await p.evaluate(() => [...document.querySelectorAll('.adm-table tbody tr')].map((r) => r.textContent))
    check(rows.length === 1 && /Lekki Cuts/.test(rows[0]), 'search finds by city')
    await p.close()

    // Bookings
    p = await open('bookings')
    check(/63 bookings/.test(await text(p, '.section-head__meta')) && (await p.evaluate(() => document.querySelectorAll('.adm-table tbody tr').length)) === 50, 'bookings come 50 a page with the full count')
    check(/Page 1 of 2/.test(await text(p, '.adm-pager')), 'and pages through the rest')
    await p.evaluate(() => [...document.querySelectorAll('.adm-pager button')].find((b) => /Older/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_bookings')).some((a) => a.p_offset === 50), 'Older asks the server for the next 50')
    await p.evaluate(() => [...document.querySelectorAll('.adm-chip')].find((b) => /No-show/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_bookings')).some((a) => a.p_status === 'no_show' && a.p_offset === 0), 'a status filter starts again from the first page')
    await p.type('.adm-search input', 'ana@')
    await wait(800)
    check((await rpcs(p, 'admin_bookings')).some((a) => a.p_search === 'ana@'), 'search is done on the server, after typing stops')
    await p.close()

    // People
    p = await open('people')
    rows = await p.evaluate(() => [...document.querySelectorAll('.adm-table tbody tr')].map((r) => r.textContent))
    check(rows.some((r) => /Miles Farra \(admin\)/.test(r) && /Email, Google/.test(r) && /Android 1\.0\.7/.test(r) && /notifications on/.test(r)), 'people show how they sign in and which app version they run')
    check(rows.some((r) => /Ana Ferreira/.test(r) && /Website only/.test(r) && /3 bookings/.test(r)), 'clients on the website say so')
    await p.evaluate(() => [...document.querySelectorAll('.adm-chip')].find((b) => /Owners/.test(b.textContent)).click())
    await wait(500)
    check((await rpcs(p, 'admin_people')).some((a) => a.p_type === 'business'), 'owners filter asks for owners')
    check(!(await p.evaluate(() => document.querySelector('.adm-table button, .adm-table input'))), 'nothing on the lists can change data')
    await p.close()

    for (const s of ['overview', 'businesses', 'bookings', 'people']) {
        p = await open(s, 390, 844)
        check(await fits(p), `${s} fits a phone, tables scroll on their own`)
        check(p.errors.length === 0, `no page errors on ${s} at 390: ${p.errors.join(' | ')}`)
        await p.close()
    }

    // Demand (doc 35): where people search from, where they want it, what found nothing, who asked to be told.
    p = await open('demand')
    const dem = await p.evaluate(() => document.querySelector('.adm-demand')?.textContent || '')
    const dcards = await p.evaluate(() => [...document.querySelectorAll('.adm-demand .stat-card')].map((c) => c.textContent))
    check(dcards.some((c) => /Searches\s*42/.test(c) && /From 3 countries\. Website 30, WhatsApp 12/.test(c)) && dcards.some((c) => /Found something to book\s*71%/.test(c)) && dcards.some((c) => /Nobody there\s*7/.test(c) && /17% of searches/.test(c)) && dcards.some((c) => /Asked to be told\s*2/.test(c) && /Waiting on 2 places/.test(c)), `the four numbers: ${JSON.stringify(dcards)}`)
    const placeRows = await p.evaluate(() => [...document.querySelectorAll('.adm-dem-places .adm-dem-row:not(.is-head)')].map((r) => ({ text: r.textContent, tile: r.querySelector('.lc-pattern')?.getAttribute('class') || '' })))
    check(placeRows.length === 3 && /Ibadan, Lagos/.test(placeRows[0].text) && /lash tech/.test(placeRows[0].text) && placeRows[0].tile.includes('lc-pattern--adire') && placeRows[1].tile.includes('lc-pattern--minho') && placeRows[2].tile.includes('lc-pattern--uli'), `places to sign up from, each in its world: ${JSON.stringify(placeRows)}`)
    await p.evaluate(() => document.querySelector('.adm-dem-places .adm-dem-row:not(.is-head)').click())
    await wait(500)
    const detail = await p.evaluate(() => ({ words: [...document.querySelectorAll('.adm-dem-word')].map((w) => w.textContent), text: document.querySelector('.adm-dem-detail')?.textContent || '', find: document.querySelector('.adm-dem-detail a')?.getAttribute('href') || '' }))
    check(detail.words.join('|') === 'lash tech3|lashes bodija1' && /Copy the waiting list \(1\)/.test(detail.text) && /Most searched on Saturdays/.test(detail.text), `a place opened: the words and the waiting list: ${detail.text}`)
    check(/google\.com\/maps\/search\/lash%20tech%20Ibadan/.test(detail.find), `and a search for businesses there: ${detail.find}`)
    const place = (await rpcs(p, 'admin_demand_place')).pop() || {}
    check(place.p_market === 'lagos' && place.p_zone === 'Ibadan' && place.p_days === 30, `asked for that place: ${JSON.stringify(place)}`)
    check(/Booked out for 3 weeks3/.test(dem) && /Free, but not when asked2/.test(dem) && /haircut, Lagos3/.test(dem) && /braids, Lagos2/.test(dem), `no time that fit, split in two: ${dem.slice(0, 600)}`)
    check(/Kenya/.test(dem) && /mostly Lagos/.test(dem) && /mostly Lisbon/.test(dem), 'countries we are not in, and where they searched')
    check(/\+254712345678/.test(dem) && /ana@x\.pt/.test(dem) && /Locappoint in their country/.test(dem), 'the Tell me when contacts are listed')
    const before = (await rpcs(p, 'admin_demand')).length
    await p.evaluate(() => [...document.querySelectorAll('.adm-demand__periods .btn')].find((b) => b.textContent === '7 days')?.click())
    await wait(500)
    const asked = await rpcs(p, 'admin_demand')
    check(asked.length === before + 1 && asked.pop().p_days === 7, 'the period can be changed')
    check(p.errors.length === 0, `no page errors on Demand: ${p.errors.join(' | ')}`)
    await p.close()
    p = await open('demand', 390, 844)
    check(await fits(p), 'Demand fits a phone')
    await p.close()
}
