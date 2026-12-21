// content4: links between our own pages. Every post and guide sends the reader on from inside its
// text, every one is linked from at least two other pages, every link lands on a page that exists,
// and the page each crawler gets without the app carries the same "read next" list as the app.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ORIGIN = 'https://locappoint.com'

export default async ({ browser, url, check, root }) => {
    const { loadAll, buildContent } = await import(pathToFileURL(path.join(root, 'scripts', 'content-html.mjs')).href)
    const { posts, guides, pages } = loadAll()
    const docs = [...posts, ...guides, ...Object.values(pages)]

    // Links to our own pages in the text, without screenshots, mail, phone or anchors on the same page.
    const linksOf = (d) => [...d.body.matchAll(/(?<!!)\[[^\]]+\]\((https:\/\/locappoint\.com[^)\s]*)\)/g)]
        .map((m) => m[1].slice(ORIGIN.length).replace(/[#?].*$/, '').replace(/\/$/, '') || '/')

    // Every page the app answers: its fixed routes, plus every post and guide.
    const app = fs.readFileSync(path.join(root, 'src', 'BookingApp.jsx'), 'utf8')
    const routes = new Set([...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((r) => !r.includes(':') && r !== '*'))
    for (const d of docs) routes.add(d.path || '/')
    routes.add('/')

    for (const d of [...posts, ...guides]) {
        const out = new Set(linksOf(d).filter((p) => p !== d.path))
        check(out.size >= 2, `${d.path}: sends the reader on to two pages or more from its text (${out.size})`)
        const from = docs.filter((o) => o !== d && linksOf(o).includes(d.path)).map((o) => o.path)
        check(from.length >= 2, `${d.path}: linked from two other pages or more (${from.join(', ') || 'none'})`)
    }
    for (const d of docs) {
        const lost = linksOf(d).filter((p) => !routes.has(p))
        check(lost.length === 0, `${d.path}: every link lands on a page (${lost.join(', ')})`)
        const bare = [...d.body.matchAll(/\[([^\]]+)\]\(https:\/\/locappoint\.com/g)].map((m) => m[1]).filter((t) => /^(here|click here|this|link|read more)$/i.test(t.trim()))
        check(bare.length === 0, `${d.path}: every link says where it goes (${bare.join(', ')})`)
    }

    // Business guides run in order, and so do client guides; the last one sends the reader on.
    for (const aud of ['business', 'client']) {
        const list = guides.filter((g) => g.audience === aud)
        list.forEach((g, i) => {
            const next = /## Next step\n\n([^\n]+)/.exec(g.body)?.[1] || ''
            const want = list[i + 1]
            check(want ? next.includes(`${ORIGIN}${want.path})`) : next.length > 20, `${g.path}: next step ${want ? `is ${want.slug}` : 'sends the reader on'}`)
        })
    }

    // Posts name the posts on the same subject; each one exists.
    for (const p of posts) {
        check(p.related.length >= 2 && p.related.every((s) => posts.some((x) => x.slug === s)), `${p.path}: names posts on the same subject (${p.related.join(', ')})`)
    }

    // The page crawlers get without the app lists what to read next.
    const built = buildContent(posts, { guides, pages })
    for (const d of [...posts, ...guides]) {
        const html = built[d.path]?.html || ''
        check(/<section><h2>More (from the blog|guides for)/.test(html), `${d.path}: read next in the page without the app`)
    }
    const first = posts[0]
    const want = first.related.slice(0, 3).map((s) => `/blog/${s}`)
    const listed = [...(built[first.path].html.split('More from the blog')[1] || '').matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    check(want.every((w, i) => listed[i] === w), `${first.path}: read next follows the posts it names (${listed.join(', ')})`)

    // ---------- What people see ----------
    if (!browser) return
    const page = await browser.newPage()
    page.errors = []
    page.on('pageerror', (e) => page.errors.push(e.message))
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
    const post = posts.find((p) => p.slug === 'stop-no-shows-salon-barbershop-nigeria')
    await page.goto(`${url}/?path=${encodeURIComponent(post.path)}&guest=1&city=lagos`, { waitUntil: 'networkidle0' })
    await new Promise((r) => setTimeout(r, 400))
    await page.evaluate(() => { window.__stay = 1 })
    const more = await page.evaluate(() => [...document.querySelectorAll('.lc-post__more a')].map((a) => a.getAttribute('href')))
    check(more[0] === `/blog/${post.related[0]}`, `post: read next starts with the post it names (${more[0]})`)
    const target = `${ORIGIN}/guides/get-paid-with-paystack`
    const clicked = await page.evaluate((t) => { const a = document.querySelector(`.lc-post__body a[href="${t}"]`); if (!a) return false; a.scrollIntoView(); a.click(); return true }, target)
    check(clicked, 'post: the Paystack guide link is in the text')
    await new Promise((r) => setTimeout(r, 600))
    const after = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent || '', stay: window.__stay === 1 }))
    check(/Paystack/.test(after.h1), `post: the link opens the guide (${after.h1})`)
    check(after.stay, 'post: the guide opens inside the app, without reloading the page')
    const next = await page.evaluate(() => [...document.querySelectorAll('.lc-post__body a')].some((a) => a.getAttribute('href') === 'https://locappoint.com/guides/calls-and-chat'))
    check(next, 'guide: next step links on to the next guide')
    check(page.errors.length === 0, `no errors (${page.errors.join('; ')})`)
    await page.close()
}
