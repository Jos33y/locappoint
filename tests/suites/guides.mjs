// content2: the guides, Help and About. Each guide is a few numbered steps with the real screens,
// the words follow the house rules, and search engines and AI tools get the same words without running
// the app: HowTo and FAQ data, a Markdown copy, llms.txt and the sitemap. In-app Help and client
// Support point at them.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const BANNED = /\b(easy|easily|simple|quick|quickly|seamless|powerful|effortless|revolutionary|leverage|just|very|really)\b/i

export default async ({ browser, url, check, root }) => {
    const { loadGuides, loadPages, loadPosts, buildContent, llmsTxt, postMarkdown, writeContent } = await import(pathToFileURL(path.join(root, 'scripts', 'content-html.mjs')).href)
    const guides = loadGuides()
    const pages = loadPages()
    const posts = loadPosts()
    const known = new Set(['/', '/explore', '/for-business', '/pricing', '/app', '/contact', '/help', '/about', '/guides', '/blog', '/privacy', '/terms', '/legal/notice', '/legal/policies', ...guides.map((g) => g.path), ...posts.map((p) => p.path)])

    // ---------- The words ----------
    check(guides.filter((g) => g.audience === 'business').length === 8 && guides.filter((g) => g.audience === 'client').length === 5, `8 guides for businesses and 5 for clients (${guides.length})`)
    for (const g of [...guides, pages.help, pages.about]) {
        const file = g.path.startsWith('/guides/') ? path.join(root, 'src', 'content', 'guides', `${g.slug}.md`) : path.join(root, 'src', 'content', 'pages', `${g.slug}.md`)
        const md = fs.readFileSync(file, 'utf8')
        // Button names in bold are the app's own words; everything else follows the house rules.
        const prose = md.replace(/\(https?:[^)]+\)/g, '').replace(/\*\*[^*]+\*\*/g, '')
        check(!/[\u2013\u2014]/.test(md), `${g.slug}: no long or short dashes`)
        check(!BANNED.test(prose), `${g.slug}: none of the banned words (${(prose.match(BANNED) || [''])[0]})`)
        check(g.description.length <= 160, `${g.slug}: description fits a search result (${g.description.length})`)
        check(`${g.seoTitle} | LocAppoint`.length <= 66, `${g.slug}: title fits a search result (${g.seoTitle.length + 13})`)
        const links = [...g.body.matchAll(/\]\(https:\/\/locappoint\.com(\/[^)#\s]*)?\)/g)].map((m) => (m[1] || '/').replace(/\/$/, '') || '/')
        check(links.every((l) => known.has(l)), `${g.slug}: every link to our own pages lands (${links.filter((l) => !known.has(l)).join(', ')})`)
    }
    for (const g of guides) {
        check(/^## The short answer/m.test(g.body), `${g.slug}: opens with the short answer`)
        check(g.steps.length >= 3 && g.steps.every((st) => st.text.length >= 40), `${g.slug}: three steps or more, each explained (${g.steps.length})`)
        check(g.faq.length >= 2, `${g.slug}: questions at the end (${g.faq.length})`)
        check(/^\d+ minutes?$/.test(g.time || ''), `${g.slug}: says how long it takes (${g.time})`)
        const shots = [...g.body.matchAll(/!\[[^\]]+\]\((\/[^)]+)\)/g)].map((m) => m[1])
        check(shots.every((s) => fs.existsSync(path.join(root, 'public', ...s.split('/').filter(Boolean)))), `${g.slug}: every screenshot exists (run scripts/guide-shots.mjs)`)
        check(fs.existsSync(path.join(root, 'public', ...g.image.split('/').filter(Boolean))), `${g.slug}: its own link preview card (run scripts/blog-og.mjs)`)
    }
    check(guides.every((g) => /!\[/.test(g.body)), `the real screens in every guide (${guides.filter((g) => !/!\[/.test(g.body)).map((g) => g.slug).join(', ')})`)
    check(pages.help.faq.length >= 18 && pages.help.faq.every((f) => f.a.length > 30), `Help: answers to ${pages.help.faq.length} questions`)

    // ---------- What the build writes ----------
    const built = buildContent(posts, { guides, pages })
    for (const g of guides) {
        const page = built[g.path]
        const how = page.ld.find((d) => d['@type'] === 'HowTo')
        check(how && how.step.length === g.steps.length && how.step.every((s) => s.name && s.text && s.url.includes('#')), `${g.slug}: HowTo data with every step`)
        check(how.totalTime && /^PT\d+M$/.test(how.totalTime), `${g.slug}: HowTo says how long (${how.totalTime})`)
        check(page.ld.some((d) => d['@type'] === 'FAQPage') && page.ld.some((d) => d['@type'] === 'BreadcrumbList'), `${g.slug}: FAQ and breadcrumb data`)
        check(page.html.includes('class="lc-step"') && page.html.split(/\s+/).length > 250, `${g.slug}: the full text with its numbered steps is in the page for crawlers`)
        const md = postMarkdown(g)
        check(md.startsWith(`# ${g.title}`) && md.includes(`https://locappoint.com${g.path}`) && !/\]\(\/guides\/shots/.test(md), `${g.slug}: the Markdown copy says where it lives, with screenshots at full addresses`)
    }
    check(built['/help'].ld[0]['@type'] === 'FAQPage' && built['/help'].ld[0].mainEntity.length === pages.help.faq.length, 'Help: FAQ data with every question')
    check(built['/about'].ld[0]['@type'] === 'AboutPage' && built['/about'].ld[0].mainEntity.legalName === 'Locappoint Technologies Ltd', 'About: AboutPage data with the company')
    check(built['/guides'].ld[0].mainEntity.itemListElement.length === guides.length, 'Guides: the list in the data')
    const llms = llmsTxt(posts, { guides, pages })
    check(guides.every((g) => llms.includes(`https://locappoint.com${g.path}.md`)) && llms.includes('/help.md') && llms.includes('/about.md'), 'llms.txt: every guide, Help and About, by their Markdown copies')
    check(llms.indexOf('## Help') < llms.indexOf('## Guides') && llms.indexOf('## Guides') < llms.indexOf('## Blog'), 'llms.txt: help and guides before the blog')

    // ---------- What the server sends to a crawler ----------
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'loca-guides-'))
    fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'))
    writeContent(dist)
    const port = 5900 + Math.floor(Math.random() * 300)
    const srv = spawn(process.execPath, [path.join(root, 'server', 'index.mjs')], { env: { ...process.env, PORT: String(port), DIST_DIR: dist, SUPABASE_URL: '', VITE_SUPABASE_URL: '' }, stdio: 'ignore' })
    try {
        for (let i = 0; i < 40; i++) {
            try { await fetch(`http://127.0.0.1:${port}/healthz`); break } catch { await new Promise((r) => setTimeout(r, 100)) }
        }
        const get = (p, headers = {}) => fetch(`http://127.0.0.1:${port}${p}`, { headers, redirect: 'manual' })
        for (const p of ['/guides', guides[0].path, guides[guides.length - 1].path, '/help', '/about']) {
            const res = await get(p)
            const html = await res.text()
            check(res.status === 200 && /<title>[^<]+\| LocAppoint<\/title>/.test(html) && /<div id="root"><(main|article) class="lc-static-post">/.test(html), `server: ${p} answers 200 with its own title and its text`)
        }
        const g = await (await get(guides[0].path)).text()
        check(g.includes('"@type":"HowTo"') && g.includes(`<meta property="og:image" content="https://locappoint.com${guides[0].image}">`), 'server: a guide carries HowTo data and its own share card')
        check((await get('/guides/no-such-guide')).status === 404, 'server: an unknown guide is a real 404')
        check((await get('/about')).status === 200, 'server: /about is a page now, not a redirect home')
        const md = await get(`${guides[0].path}.md`)
        check(md.status === 200 && /text\/markdown/.test(md.headers.get('content-type')), 'server: a guide\'s Markdown copy')
        const asked = await get('/help', { Accept: 'text/markdown' })
        check(/text\/markdown/.test(asked.headers.get('content-type')) && (await asked.text()).startsWith('# Help'), 'server: an agent asking for Markdown gets Help as Markdown')
        const map = await (await get('/sitemap.xml')).text()
        check(['/guides', '/help', '/about', ...guides.map((x) => x.path)].every((p) => map.includes(`<loc>https://locappoint.com${p}</loc>`)), 'server: guides, Help and About in the sitemap')
    } finally {
        srv.kill()
        fs.rmSync(dist, { recursive: true, force: true })
    }

    // ---------- What people see ----------
    if (!browser) return
    const open = async (p, vw = 1280, extra = '&guest=1&city=lagos') => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vw < 1024 ? 844 : 860, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(p)}${extra}`, { waitUntil: 'networkidle0' })
        await new Promise((r) => setTimeout(r, 500))
        return page
    }
    const look = (page) => page.evaluate(() => {
        const main = document.querySelector('main') || document.body
        const texts = [...main.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length)
        const steps = [...document.querySelectorAll('.lc-rail__step')]
        return {
            h1: document.querySelector('h1')?.textContent || '',
            groups: ['business', 'client'].map((id) => document.getElementById(id)?.querySelectorAll('.lc-learn-card').length || 0),
            index: document.querySelectorAll('.lc-sides .lc-learn-index a').length,
            steps: steps.length,
            numbers: steps.map((s) => s.querySelector('.lc-rail__num')?.textContent),
            shots: [...document.querySelectorAll('.lc-rail img')].map((i) => i.naturalWidth),
            stage: Boolean(document.querySelector('.lc-rail__stage img.is-shown')) && getComputedStyle(document.querySelector('.lc-rail__stage')).display !== 'none',
            inline: [...document.querySelectorAll('.lc-rail__inline')].filter((f) => f.getClientRects().length).length,
            questions: document.querySelectorAll('.lc-help-item').length,
            upper: texts.filter((e) => getComputedStyle(e).textTransform === 'uppercase').map((e) => e.textContent.trim().slice(0, 20)),
            small: texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)),
            over: document.documentElement.scrollWidth > window.innerWidth + 1,
            footer: ['/guides', '/help', '/about'].every((h) => [...document.querySelectorAll('footer a')].some((a) => a.getAttribute('href') === h)),
        }
    })

    const index = await open('/guides')
    const iv = await look(index)
    check(/^Step by step/.test(iv.h1) && iv.groups.join(',') === '8,5' && iv.index === guides.length, `guides: the paper card lists all ${guides.length}, then 8 and 5 drawn (${iv.groups.join(',')}, ${iv.index})`)
    check(iv.footer, 'guides: the footer links to Guides, Help and About')
    check(index.errors.length === 0, `guides: no errors (${index.errors[0] || ''})`)
    await index.close()

    for (const vw of [1280, 390, 320]) {
        for (const g of guides) {
            const page = await open(g.path, vw)
            await page.evaluate(() => Promise.all([...document.querySelectorAll('.lc-rail img')].map((i) => (i.loading = 'eager', i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r })))))
            const v = await look(page)
            const at = `${g.slug} at ${vw}`
            check(v.h1 === g.title, `${at}: the title`)
            check(v.steps === g.steps.length && v.numbers.join() === g.steps.map((_, i) => String(i + 1)).join(), `${at}: ${g.steps.length} numbered steps on the line (${v.numbers.join()})`)
            const withShot = g.steps.filter((s) => s.image).length
            check(vw === 1280 ? v.stage && v.inline === 0 : v.inline === withShot, `${at}: ${vw === 1280 ? 'the real screen in a phone beside the steps' : `each screen under its step (${v.inline} of ${withShot})`}`)
            check(v.shots.every((w) => w > 0), `${at}: every screenshot shows (${v.shots.join(',')})`)
            check(!v.over, `${at}: nothing past the edge of the screen`)
            check(v.upper.length === 0, `${at}: no capitals-only labels (${v.upper.join(', ')})`)
            check(v.small.length === 0, `${at}: text is 12px or more (${v.small.join(', ')})`)
            check(page.errors.length === 0, `${at}: no errors (${page.errors[0] || ''})`)
            await page.close()
        }
    }
    for (const [p, title] of [['/help', 'How can we help?'], ['/about', 'About LocAppoint']]) {
        for (const vw of [1280, 390]) {
            const page = await open(p, vw)
            const v = await look(page)
            check(v.h1 === title && !v.over && v.small.length === 0 && v.upper.length === 0 && page.errors.length === 0, `${p} at ${vw}: reads well (${v.h1}, ${v.small.join(',')}${page.errors[0] || ''})`)
            if (p === '/help') check(v.questions === pages.help.faq.length, `/help at ${vw}: every question (${v.questions})`)
            await page.close()
        }
    }

    // Help: the question box finds answers as you type, and says so when nothing matches.
    const ask = await open('/help', 390)
    await ask.type('#lc-help-q', 'refund')
    await new Promise((r) => setTimeout(r, 300))
    const asked = await ask.evaluate(() => ({ shown: document.querySelectorAll('.lc-help-item').length, count: document.querySelector('.lc-learn-ask__count')?.textContent || '', open: document.querySelectorAll('.lc-help-item[open]').length }))
    check(asked.shown > 0 && asked.shown < pages.help.faq.length && /answer/.test(asked.count) && asked.open === asked.shown, `Help: "refund" finds ${asked.shown} answers, open (${asked.count})`)
    await ask.click('#lc-help-q', { clickCount: 3 })
    await ask.type('#lc-help-q', 'zzqx')
    await new Promise((r) => setTimeout(r, 300))
    const none = await ask.evaluate(() => document.querySelector('.lc-learn-ask__count')?.textContent || '')
    check(/Ask a person/.test(none), `Help: nothing found points to a person (${none})`)
    const desk = await ask.evaluate(() => document.querySelector('.lc-help-desk__hours')?.textContent || '')
    check(/Nigeria time/.test(desk), `Help: a visitor in Nigeria sees Nigeria's support hours (${desk})`)
    await ask.close()

    // The Learn menu: Guides, Help and the blog from the header, on a laptop and in the phone menu.
    const menu = await open('/', 1280)
    await menu.click('.loca-app-header__learnbtn')
    await new Promise((r) => setTimeout(r, 200))
    const learn = await menu.evaluate(() => [...document.querySelectorAll('.loca-app-header__learnpanel a')].filter((a) => a.getClientRects().length).map((a) => a.getAttribute('href')))
    check(learn.join() === '/guides,/help,/blog', `header: Learn opens Guides, Help and Blog (${learn.join()})`)
    await menu.keyboard.press('Escape')
    const shut = await menu.evaluate(() => document.querySelector('.loca-app-header__learnbtn').getAttribute('aria-expanded'))
    check(shut === 'false', 'header: Escape closes Learn')
    await menu.close()
    const phone = await open('/', 390)
    await phone.click('.loca-app-header__menu-btn')
    await new Promise((r) => setTimeout(r, 300))
    const plinks = await phone.evaluate(() => [...document.querySelectorAll('.loca-app-header__learnpanel a')].filter((a) => a.getClientRects().length).map((a) => [a.getAttribute('href'), Math.round(a.getBoundingClientRect().height)]))
    check(plinks.length === 3 && plinks.every(([, h]) => h >= 44), `phone menu: Guides, Help and Blog, each 44px to tap (${JSON.stringify(plinks)})`)
    await phone.close()

    // The front page and For business lead to them.
    const front = await open('/', 1280)
    const doors = await front.evaluate(() => [...document.querySelectorAll('.lc-learn-doors a')].map((a) => a.getAttribute('href')))
    check(doors.join() === '/guides,/help,/blog', `front page: Learn how it works opens Guides, Help and Blog (${doors.join()})`)
    await front.close()
    const fb = await open('/for-business', 1280)
    const fbl = await fb.evaluate(() => [...document.getElementById('lc-learn-biz').closest('section').querySelectorAll('a')].map((a) => a.getAttribute('href')).filter(Boolean))
    check(fbl.filter((h) => h.startsWith('/guides/')).length === 4 && fbl.includes('/guides'), `For business: four guides and all of them (${fbl.join(', ')})`)
    await fb.close()

    // In-app Help lists the business guides; client Support points at Help and the guides.
    const help = await open('/portal/help', 390, '')
    const links = await help.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('/guides/')))
    check(guides.filter((g) => g.audience === 'business').every((g) => links.includes(g.path)), `in-app Help: every guide for businesses (${links.length})`)
    await help.close()
    const sup = await open('/client/support', 390, '')
    const supLinks = await sup.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')))
    check(supLinks.includes('/help') && supLinks.includes('/guides'), 'client Support: points at Help and the guides')
    await sup.close()
}
