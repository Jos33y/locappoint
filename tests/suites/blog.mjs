// content1: the blog. People get readable posts on a phone and a laptop; search engines and AI tools get
// the same words without running the app: full text in the page, structured data, a Markdown copy,
// llms.txt and the sitemap. The words follow the house rules.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const BANNED = /\b(easy|easily|simple|quick|quickly|seamless|powerful|effortless|revolutionary|leverage|just|very|really)\b/i

export default async ({ browser, url, check, root }) => {
    const { loadPosts, buildContent, llmsTxt, postMarkdown, writeContent } = await import(pathToFileURL(path.join(root, 'scripts', 'content-html.mjs')).href)
    const posts = loadPosts()

    // ---------- The words ----------
    check(posts.length >= 4, `four posts or more (${posts.length})`)
    for (const p of posts) {
        const md = fs.readFileSync(path.join(root, 'src', 'content', 'blog', `${p.slug}.md`), 'utf8')
        check(!/[\u2013\u2014]/.test(md), `${p.slug}: no long or short dashes`)
        check(!BANNED.test(md.replace(/\(https?:[^)]+\)/g, '')), `${p.slug}: none of the banned words (${(md.match(BANNED) || [''])[0]})`)
        check(p.description.length <= 160, `${p.slug}: description fits a search result (${p.description.length})`)
        check(`${p.seoTitle} | LocAppoint`.length <= 66, `${p.slug}: title fits a search result (${p.seoTitle.length + 13})`)
        check(/^## The short answer/m.test(p.body), `${p.slug}: opens with the short answer`)
        check(p.faq.length >= 3 && p.faq.every((f) => f.a.length > 40), `${p.slug}: three questions or more, each answered (${p.faq.length})`)
        check(/\]\(https:\/\/locappoint\.com\/for-business\)/.test(p.body), `${p.slug}: ends with the way in for a business`)
        check(p.published && p.checked, `${p.slug}: dated`)
        check(p.figures.length >= 2, `${p.slug}: the answer in figures (${p.figures.length})`)
        check(['adire', 'uli', 'arewa', 'benin', 'azulejo', 'calcada', 'minho', 'arraiolos'].includes(p.world), `${p.slug}: drawn in one of the eight worlds (${p.world})`)
        check(fs.existsSync(path.join(root, 'public', 'blog', 'og', `${p.slug}.png`)), `${p.slug}: its own link preview card (run scripts/blog-og.mjs)`)
    }
    // Every link to one of our posts points at a post that exists.
    const slugs = new Set(posts.map((p) => p.slug))
    const inner = posts.flatMap((p) => [...p.body.matchAll(/https:\/\/locappoint\.com\/blog\/([a-z0-9-]+)/g)].map((m) => m[1]))
    check(inner.every((s) => slugs.has(s)), `links between posts all land (${inner.filter((s) => !slugs.has(s)).join(', ')})`)

    // ---------- What the build writes ----------
    const pages = buildContent(posts)
    for (const p of posts) {
        const page = pages[`/blog/${p.slug}`]
        const types = page.ld.map((d) => d['@type'])
        check(types.includes('BlogPosting') && types.includes('FAQPage') && types.includes('BreadcrumbList'), `${p.slug}: BlogPosting, FAQPage and BreadcrumbList data`)
        check(page.ld[0].author.name === 'Vincent Onu' && page.ld[0].dateModified === p.checked, `${p.slug}: author and date in the data`)
        check(page.html.includes('<h1>') && page.html.includes('<table>') && page.html.split(/\s+/).length > 600, `${p.slug}: the full text is in the page for crawlers`)
        check(!/<script|onerror=|javascript:/i.test(page.html), `${p.slug}: no script in the page text`)
        const md = postMarkdown(p)
        check(md.startsWith(`# ${p.title}`) && md.includes('Vincent Onu') && md.includes(`https://locappoint.com/blog/${p.slug}`), `${p.slug}: the Markdown copy says what it is, who wrote it and where it lives`)
    }
    const llms = llmsTxt(posts)
    check(llms.startsWith('# LocAppoint\n\n> '), 'llms.txt: a title and a one-paragraph summary')
    check(posts.every((p) => llms.includes(`https://locappoint.com/blog/${p.slug}.md`)), 'llms.txt: every post, by its Markdown copy')

    // ---------- What the server sends to a crawler ----------
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'loca-blog-'))
    fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'))
    writeContent(dist)
    const port = 5600 + Math.floor(Math.random() * 300)
    const srv = spawn(process.execPath, [path.join(root, 'server', 'index.mjs')], { env: { ...process.env, PORT: String(port), DIST_DIR: dist, SUPABASE_URL: '', VITE_SUPABASE_URL: '' }, stdio: 'ignore' })
    try {
        for (let i = 0; i < 40; i++) {
            try { await fetch(`http://127.0.0.1:${port}/healthz`); break } catch { await new Promise((r) => setTimeout(r, 100)) }
        }
        const get = (p, headers = {}) => fetch(`http://127.0.0.1:${port}${p}`, { headers })
        const first = posts[0]
        const res = await get(`/blog/${first.slug}`)
        const html = await res.text()
        check(res.status === 200, 'server: a post answers 200')
        check(html.includes(`<title>${first.seoTitle} | LocAppoint</title>`), 'server: the post has its own title')
        check(html.includes('"@type":"FAQPage"') && html.includes('"@type":"BlogPosting"'), 'server: structured data in the page')
        check(html.includes(`<link rel="alternate" type="text/markdown" href="https://locappoint.com/blog/${first.slug}.md">`), 'server: the page points AI tools at its Markdown copy')
        check(html.includes('<h2 id="the-short-answer">'), 'server: the text is inside the page without JavaScript')
        check(html.includes(`<meta property="og:image" content="https://locappoint.com/blog/og/${first.slug}.png">`) && html.includes('<meta property="og:image:width" content="1200">'), 'server: the post shares with its own card')
        check((await get('/blog/no-such-post')).status === 404, 'server: an unknown post is a real 404')
        const md = await get(`/blog/${first.slug}.md`)
        check(md.status === 200 && /text\/markdown/.test(md.headers.get('content-type')), 'server: the .md copy is served as Markdown')
        const asked = await get(`/blog/${first.slug}`, { Accept: 'text/markdown' })
        check(/text\/markdown/.test(asked.headers.get('content-type')) && (await asked.text()).startsWith('# '), 'server: an agent asking for Markdown gets it at the page address')
        check((await (await get('/llms.txt')).text()).includes('## Blog'), 'server: /llms.txt')
        check((await get('/llms-full.txt')).status === 200, 'server: /llms-full.txt')
        const map = await (await get('/sitemap.xml')).text()
        check(posts.every((p) => map.includes(`<loc>https://locappoint.com/blog/${p.slug}</loc><lastmod>${p.checked}</lastmod>`)), 'server: every post in the sitemap with its date')
        const robots = await (await get('/robots.txt')).text()
        check(/User-agent: \*\nAllow: \//.test(robots) && !/Disallow: \/blog/.test(robots), 'server: robots.txt lets every crawler read the blog')
    } finally {
        srv.kill()
        fs.rmSync(dist, { recursive: true, force: true })
    }

    // ---------- What people see ----------
    if (!browser) return
    const open = async (p, vw = 1280, vh = 860) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(p)}&guest=1&city=lagos`, { waitUntil: 'networkidle0' })
        await new Promise((r) => setTimeout(r, 500))
        return page
    }
    const look = (page) => page.evaluate(() => {
        const main = document.querySelector('main')
        const texts = [...main.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length)
        const taps = [...main.querySelectorAll('.lc-post__crumbs a, .lc-post__toc a, .lc-post__more a')].filter((a) => a.getClientRects().length)
        return {
            h1: document.querySelector('h1')?.textContent || '',
            title: document.title,
            cards: document.querySelectorAll('.lc-blog-lead, .lc-learn-grid--posts .lc-learn-card').length,
            tables: document.querySelectorAll('.lc-post__body table').length,
            toc: document.querySelectorAll('.lc-post__toc a').length,
            upper: texts.filter((e) => getComputedStyle(e).textTransform === 'uppercase').map((e) => e.textContent.trim().slice(0, 20)),
            small: texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)),
            over: document.documentElement.scrollWidth > window.innerWidth + 1,
            short: taps.filter((a) => a.getBoundingClientRect().height < 44).map((a) => a.textContent.trim().slice(0, 20)),
            measure: (() => { const b = document.querySelector('.lc-post__body p'); return b ? b.getBoundingClientRect().width / parseFloat(getComputedStyle(b).fontSize) : 0 })(),
            footer: [...document.querySelectorAll('footer a')].some((a) => a.getAttribute('href') === '/blog'),
            cover: Boolean(document.querySelector('.lc-post-cover svg, .lc-blog-lead__world svg')),
            figures: document.querySelectorAll('.lc-post-answer__item').length,
            cta: Boolean(document.querySelector('.lc-home-cta .lc-home-btn--primary')),
            fold: (() => { const d = document.querySelector('details.lc-post__toc'); return d ? (d.open ? 'open' : 'closed') : 'none' })(),
            tocBelow: (() => { const t = document.querySelector('.lc-post__toc'); const b = document.querySelector('.lc-post__body'); return t && b ? b.getBoundingClientRect().top - t.getBoundingClientRect().bottom : 0 })(),
        }
    })

    const index = await open('/blog')
    const iv = await look(index)
    check(/^Prices, no-shows/.test(iv.h1) && iv.cards === posts.length, `blog: the newest post large, a card for each of the others (${iv.cards})`)
    check(iv.footer, 'blog: the footer links to the blog')
    check(iv.cover && iv.cta, 'blog: each card shows its world, and the page ends with the way in')
    check(index.errors.length === 0, `blog: no errors (${index.errors[0] || ''})`)
    await index.close()

    for (const vw of [1280, 390, 320]) {
        for (const p of posts) {
            const page = await open(`/blog/${p.slug}`, vw)
            const v = await look(page)
            const at = `${p.slug} at ${vw}`
            check(v.h1 === p.title, `${at}: the title`)
            check(v.title.startsWith(p.seoTitle), `${at}: the tab title (${v.title})`)
            check(v.tables >= 1 && v.toc >= 4, `${at}: tables and the list of sections (${v.tables}, ${v.toc})`)
            check(v.cover && v.figures === p.figures.length && v.cta, `${at}: the world band, the answer in figures and the way in`)
            check(vw === 1280 ? v.fold === 'none' : v.fold === 'closed', `${at}: the sections ${vw === 1280 ? 'sit beside the text' : 'fold to one line'} (${v.fold})`)
            check(!v.over, `${at}: nothing past the edge of the screen`)
            check(v.upper.length === 0, `${at}: no capitals-only labels (${v.upper.join(', ')})`)
            check(v.small.length === 0, `${at}: text is 12px or more (${v.small.join(', ')})`)
            check(vw === 1280 || v.short.length === 0, `${at}: links are 44px tall to tap (${v.short.join(', ')})`)
            check(vw !== 1280 || (v.measure > 30 && v.measure < 42), `${at}: lines stay a readable length (${v.measure.toFixed(1)} em)`)
            check(page.errors.length === 0, `${at}: no errors (${page.errors[0] || ''})`)
            await page.close()
        }
    }

    // Copy puts the message on the clipboard and says so.
    const msg = await open('/blog/stop-no-shows-salon-barbershop-nigeria', 390)
    await msg.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })
    const btn = await msg.$('.lc-msg__copy')
    const box = await btn.boundingBox()
    await btn.tap()
    await new Promise((r) => setTimeout(r, 200))
    const copied = await msg.evaluate(() => ({ text: window.__copied, label: document.querySelector('.lc-msg__copy').textContent }))
    check(box.height >= 44, `Copy is 44px tall to tap (${box.height})`)
    check(copied.text.startsWith('Hi Tolu') && !copied.text.includes('Copy') && copied.label === 'Copied', `Copy copies the message only and says Copied (${copied.label})`)
    await msg.close()

    // A link from one post to another stays inside the app.
    const page = await open('/blog/haircut-price-lagos', 390)
    await page.evaluate(() => { window.__stay = true; document.querySelector('.lc-post__body a[href$="/blog/stop-no-shows-salon-barbershop-nigeria"]').click() })
    await new Promise((r) => setTimeout(r, 600))
    const moved = await page.evaluate(() => ({ stay: window.__stay === true, h1: document.querySelector('h1')?.textContent }))
    check(moved.stay && /no-shows/.test(moved.h1), `a link between posts opens the next post without reloading (${moved.h1})`)
    await page.close()
}
