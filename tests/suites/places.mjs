// city1: a page for each city and each trade in it, published only with three or more live businesses
// (never a demo, the Play reviewer's or one with nothing to book). Words written for each page. The
// server sends the list and the data for crawlers, the sitemap carries the published ones, and
// business pages link back to their city and trade.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const BANNED = /\b(easy|easily|simple|quick|quickly|seamless|powerful|effortless|revolutionary|leverage|just|very|really)\b/i
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))

export default async ({ browser, url, check, root }) => {
    const mod = (p) => import(pathToFileURL(path.join(root, ...p.split('/'))).href)
    const { CITY_PAGES, MIN_LIVE, placePage, placeIndex, publishedPaths, placeOf } = await mod('src/constants/places.js')
    const seo = await mod('server/seo.mjs')
    const { RESERVED_SLUGS } = await mod('src/constants/reservedSlugs.js')
    const { loadPosts } = await mod('scripts/content-html.mjs')
    const posts = new Set(loadPosts().map((p) => p.slug))

    // ---------- The words ----------
    check(CITY_PAGES.map((c) => c.country).join() === 'PT,PT,NG', 'Portugal first: Porto, Lisbon, then Lagos')
    check(MIN_LIVE === 3, 'three live businesses before a page is published')
    const pages = CITY_PAGES.flatMap((c) => [[c.path, c], ...Object.values(c.categories).map((x) => [`${c.path}/${x.path}`, x])])
    for (const [p, w] of pages) {
        const text = JSON.stringify(w.categories ? { ...w, categories: null } : w)
        check(!/[\u2013\u2014]/.test(text), `${p}: no long or short dashes`)
        check(!BANNED.test(text), `${p}: none of the banned words (${(text.match(BANNED) || [''])[0]})`)
        check(`${w.seoTitle} | LocAppoint`.length <= 66, `${p}: title fits a search result (${w.seoTitle.length + 13})`)
        check(w.description.length <= 160 && w.description.length >= 90, `${p}: description fits a search result (${w.description.length})`)
        check(/\? /.test(w.owner), `${p}: the owner line opens with a question for the heading`)
        check((w.read || []).every((s) => posts.has(s)), `${p}: every post it points to exists`)
        if (!w.categories) check(w.points.length === 3, `${p}: three things to know`)
    }
    for (const field of ['lede', 'owner', 'description', 'seoTitle']) {
        const all = pages.map(([, w]) => w[field])
        check(new Set(all).size === all.length, `every page has its own ${field}, never a template`)
    }
    const points = pages.flatMap(([, w]) => w.points || [])
    check(new Set(points).size >= points.length - 6, `points are written for each page (${points.length - new Set(points).size} repeated)`)
    check(CITY_PAGES.every((c) => c.faq.length === 3), 'every city answers three questions')
    check(CITY_PAGES.filter((c) => c.country === 'PT').every((c) => Object.values(c.categories).every((x) => !x.read.some((s) => /nigeria|lagos/.test(s)))), 'Portuguese pages do not point at posts about Nigeria')

    // ---------- Addresses ----------
    check(placePage('/lagos')?.city.market === 'lagos' && !placePage('/lagos').category, '/lagos is the Lagos page')
    check(placePage('/lagos/barbers/')?.key === 'barbershop', '/lagos/barbers is barbers in Lagos, with or without the slash')
    check(placePage('/porto/braids')?.unknown === true, 'a trade with no page in that city is not one')
    check(placePage('/paris') === null && placePage('/lagos/barbers/x') === null, 'other addresses are not city pages')
    check(['porto', 'lisbon', 'lisboa', 'lagos', 'guides'].every((s) => RESERVED_SLUGS.has(s)), 'city names and guides can never be a business address')
    check(['porto', 'lisbon', 'lagos'].every((s) => seo.slugOf(`/${s}`) === null), 'the server never looks up a city as a business')
    const sql = fs.readFileSync(path.join(root, 'supabase', 'migrations', 'city1.sql'), 'utf8')
    check(/businesses_slug_learn/.test(sql) && /'guides', 'blog', 'help', 'about'/.test(sql), 'the database keeps guides, blog, help and about for us')

    // ---------- The rule ----------
    const biz = (id, category, extra = {}) => ({ id, slug: `biz-${id}`, business_name: `Biz ${id}`, category, market: 'lagos', city: 'Lagos', neighbourhood: 'Yaba', is_demo: false, bookable: true, ...extra })
    const rows = [biz(1, 'barbershop'), biz(2, 'barbershop'), biz(3, 'barbershop'), biz(4, 'braids'), biz(5, 'barbershop', { is_demo: true }), biz(6, 'barbershop', { bookable: false }), biz(7, 'braids', { is_review: true }), biz(8, 'braids', { market: 'porto' })]
    const index = placeIndex(rows)
    check(index.lagos.count === 4 && index.lagos.published, `Lagos counts its four live businesses (${index.lagos.count})`)
    check(index.lagos.categories.barbershop.count === 3 && index.lagos.categories.barbershop.published, 'three barbers publish the barbers page')
    check(index.lagos.categories.braids.count === 1 && !index.lagos.categories.braids.published, 'a demo, the reviewer and a business with nothing to book never count')
    check(!index.porto.published && !index.lisbon.published, 'cities below three stay unpublished')
    check(publishedPaths(index).join() === '/lagos,/lagos/barbers', `only published pages reach the sitemap (${publishedPaths(index).join()})`)
    const at = placeOf(index, rows[0])
    check(at.city.path === '/lagos' && at.category.path === '/lagos/barbers' && at.others.length === 2, 'a business sits in its city and trade, beside the others in it')
    check(placeOf(index, rows[3]).category === null, 'a trade below three is not linked from its businesses')

    // ---------- What the server says ----------
    const lagos = seo.placeMeta(placePage('/lagos/barbers'), index)
    const types = [].concat(lagos.meta.ld).map((d) => d['@type'])
    check(!lagos.meta.noindex && types.includes('CollectionPage') && types.includes('BreadcrumbList'), `a published page is indexed, with its list and where it sits (${types.join()})`)
    check([].concat(lagos.meta.ld).find((d) => d['@type'] === 'CollectionPage').mainEntity.itemListElement.length === 3, 'its list carries the three barbers')
    check(['/biz-1', '/biz-2', '/biz-3'].every((p) => lagos.html.includes(`href="${p}"`)) && !lagos.html.includes('biz-5') && !lagos.html.includes('biz-6'), 'the page crawlers get links to each business, never the demo')
    check(lagos.html.includes('href="/lagos"') && lagos.html.includes('href="/for-business"') && lagos.html.includes('href="/guides/set-up-your-booking-page"'), 'and back to the city, and on to For business and the guides')
    check(/^<main/.test(lagos.html) && (lagos.html.match(/<h1>/g) || []).length === 1, 'one heading at the top')
    const city = seo.placeMeta(placePage('/lagos'), index)
    check([].concat(city.meta.ld).some((d) => d['@type'] === 'FAQPage') && city.html.includes('href="/lagos/barbers"') && !city.html.includes('href="/lagos/braids"'), 'the city page answers its questions and links only to published trades')
    const porto = seo.placeMeta(placePage('/porto'), index)
    check(porto.meta.noindex === true && !porto.published, 'an unpublished page opens but stays out of search')
    check(seo.sitemapXml([], {}, publishedPaths(index)).includes('<loc>https://locappoint.com/lagos/barbers</loc>'), 'the sitemap lists published pages')
    const withTrail = seo.businessMeta({ ...rows[0], country: 'NG' }, { index })
    check(Array.isArray(withTrail.ld) && withTrail.ld[1]['@type'] === 'BreadcrumbList' && withTrail.ld[1].itemListElement.map((x) => x.name).join(' / ') === 'LocAppoint / Lagos / Barbers in Lagos / Biz 1', 'a business page tells Google where it sits')
    check(!Array.isArray(seo.businessMeta({ ...rows[4], country: 'NG' }, { index }).ld), 'a demo gets no trail')

    // ---------- The real server, with a pretend Supabase ----------
    const fake = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://x')
        const json = (v) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)) }
        if (u.pathname === '/rest/v1/businesses' && u.searchParams.get('slug')) return json(rows.filter((b) => `eq.${b.slug}` === u.searchParams.get('slug')).map((b) => ({ ...b, country: 'NG' })))
        if (u.pathname === '/rest/v1/businesses') return json(rows.filter((b) => !b.is_review))
        if (u.pathname === '/rest/v1/services' && u.searchParams.get('select') === 'business_id') return json(rows.filter((b) => b.bookable).map((b) => ({ business_id: b.id })))
        json([])
    })
    const supa = await listen(fake)
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'loca-places-'))
    fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'))
    const port = 40000 + Math.floor(Math.random() * 20000)
    const proc = spawn(process.execPath, [path.join(root, 'server', 'index.mjs')], {
        env: { ...process.env, PORT: String(port), DIST_DIR: dist, VITE_SUPABASE_URL: `http://127.0.0.1:${supa}`, VITE_SUPABASE_ANON_KEY: 'anon-key' },
        stdio: ['ignore', 'pipe', 'pipe'],
    })
    let log = ''
    proc.stdout.on('data', (d) => { log += d })
    proc.stderr.on('data', (d) => { log += d })
    for (let i = 0; i < 50 && !log.includes('LocAppoint web on'); i++) await new Promise((r) => setTimeout(r, 100))
    const get = (p) => new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: p, headers: { host: 'locappoint.com' } }, (res) => {
            const chunks = []
            res.on('data', (c) => chunks.push(c))
            res.on('end', () => resolve({ status: res.statusCode, robots: res.headers['x-robots-tag'] || '', body: Buffer.concat(chunks).toString() }))
        })
        req.on('error', reject)
        req.end()
    })
    try {
        let r = await get('/lagos/barbers')
        check(r.status === 200 && /<title>Barbers in Lagos you can book today \| LocAppoint<\/title>/.test(r.body) && !r.robots, `/lagos/barbers is served with its own title, indexed (${r.status} ${r.robots})`)
        check(/<div id="root"><main class="lc-static-post">/.test(r.body) && r.body.includes('href="/biz-1"'), 'with the list inside the page, for crawlers')
        r = await get('/porto')
        check(r.status === 200 && /noindex/.test(r.robots), 'an unpublished city opens, kept out of search')
        r = await get('/porto/braids')
        check(r.status === 404, 'a trade with no page is a real 404')
        r = await get('/sitemap.xml')
        check(r.body.includes('<loc>https://locappoint.com/lagos</loc>') && r.body.includes('<loc>https://locappoint.com/lagos/barbers</loc>') && !r.body.includes('/porto<'), 'the sitemap carries the published city and trade, not the others')
        r = await get('/biz-1')
        check(/"@type":"BreadcrumbList"/.test(r.body) && r.body.includes('https://locappoint.com/lagos/barbers'), 'a business page carries its trail')
    } finally {
        proc.kill()
        fake.close()
        fs.rmSync(dist, { recursive: true, force: true })
    }

    // ---------- What people see ----------
    if (!browser) return
    const open = async (p, vw = 390, extra = '') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: 844, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(p)}&guest=1&city=lagos&lagoscity=1${extra}`, { waitUntil: 'networkidle0' })
        await new Promise((r) => setTimeout(r, 600))
        return page
    }
    const look = (page) => page.evaluate(() => {
        const main = document.querySelector('main') || document.body
        const texts = [...main.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length)
        const taps = [...main.querySelectorAll('a, button')].filter((e) => e.getClientRects().length && !e.closest('.lc-cl-result'))
        return {
            h1: document.querySelector('h1')?.textContent || '',
            count: document.querySelector('.lc-place__count')?.textContent || '',
            cards: [...document.querySelectorAll('.lc-cl-results > li:not(.is-skeleton)')].map((l) => l.textContent),
            trades: [...document.querySelectorAll('.lc-place__trades a')].map((a) => a.getAttribute('href')),
            know: document.querySelectorAll('.lc-place__know li').length,
            faq: document.querySelectorAll('.lc-place__faq dt').length,
            owner: document.querySelector('.lc-place__owner h2')?.textContent || '',
            small: texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)),
            upper: texts.filter((e) => getComputedStyle(e).textTransform === 'uppercase').map((e) => e.textContent.trim().slice(0, 20)),
            short: taps.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 20)),
            over: document.documentElement.scrollWidth > window.innerWidth + 1,
            soon: Boolean(document.querySelector('.lc-place__soon')),
            title: document.title,
        }
    })

    let page = await open('/lagos')
    let v = await look(page)
    check(v.h1.startsWith('Book appointments in Lagos') && v.count === '4 places taking bookings', `Lagos: the title and how many take bookings (${v.h1} / ${v.count})`)
    check(v.cards.length === 4 && !v.cards.some((c) => /Demo Barbers|Empty Chair/.test(c)), `Lagos: four places, never the demo or one with nothing to book (${v.cards.length})`)
    check(v.trades.join() === '/lagos/barbers', `Lagos: links to the barbers page only (${v.trades.join()})`)
    check(v.faq === 3 && /^Run a business in Lagos\?$/.test(v.owner), `Lagos: questions, and a word for owners (${v.owner})`)
    check(v.small.length === 0 && v.upper.length === 0 && !v.over, `Lagos: 12px text or more, no capitals, fits the phone (${[...v.small, ...v.upper].join(', ')})`)
    check(v.short.length === 0, `Lagos: every tap 44px or more (${v.short.join(', ')})`)
    check(page.errors.length === 0, `Lagos: no errors (${page.errors.join('; ')})`)
    await page.evaluate(() => document.querySelector('.lc-place__trades a').click())
    await new Promise((r) => setTimeout(r, 600))
    v = await look(page)
    check(v.h1 === 'Barbers in Lagos' && v.cards.length === 3 && v.know === 3, `barbers: three barbers and three things to know (${v.h1}, ${v.cards.length}, ${v.know})`)
    check(/Barbers in Lagos you can book today \| LocAppoint/.test(v.title), 'barbers: the tab says what the page is')
    await page.close()

    page = await open('/lagos/braids', 1280)
    v = await look(page)
    check(v.h1 === 'Braids in Lagos' && v.cards.length === 1 && v.soon, 'braids: below three it still shows who takes bookings, and says more are joining')
    check(!v.over && page.errors.length === 0, 'braids: fits a laptop, no errors')
    await page.close()

    page = await open('/fade-republic')
    await new Promise((r) => setTimeout(r, 600))
    const links = await page.evaluate(() => [...document.querySelectorAll('.lc-place-links a')].map((a) => a.getAttribute('href')))
    check(links.includes('/lagos/barbers') && links.includes('/lagos') && links.includes('/yaba-cuts') && !links.includes('/demo-barbers-lagos'), `a business page links to its trade, its city and the others (${links.join(', ')})`)
    await page.close()

    page = await open('/explore', 390, '&country=ng')
    const ways = await page.evaluate(() => [...document.querySelectorAll('.lc-br-cities a')].map((a) => a.getAttribute('href')))
    check(ways.includes('/lagos') && ways.includes('/lagos/barbers'), `Explore lists the published city pages (${ways.join(', ')})`)
    await page.close()

    if (process.env.SHOTS) {
        for (const [p, vw, name] of [['/lagos', 390, 'lagos-phone'], ['/lagos/barbers', 1280, 'barbers-laptop'], ['/fade-republic', 390, 'business-links']]) {
            const s = await open(p, vw)
            await s.setViewport({ width: vw, height: 3000, isMobile: vw < 1024, hasTouch: vw < 1024 })
            await new Promise((r) => setTimeout(r, 500))
            await s.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`), fullPage: true })
            await s.close()
        }
    }
}
