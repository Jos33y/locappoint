// content1, content2: the blog, the guides, Help and About for readers who do not run the app.
// Runs after `vite build` and writes:
//   dist/content.json        each page's title, description, structured data and full text as HTML,
//                            which the site server puts inside the page (search engines, link previews,
//                            AI tools that read a page without running it)
//   dist/<page>.md           each page as plain Markdown, for AI tools and agents
//                            (blog/<slug>.md, guides/<slug>.md, help.md, about.md)
//   dist/llms.txt            what LocAppoint is and where everything is, for AI tools (llmstxt.org)
//   dist/llms-full.txt       every post, guide and answer in one file
// Reads the same Markdown files as the app. A failure is reported and does not stop the deploy.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPost, longDate } from '../src/content/markdown.js'
import { AUTHOR, BLOG, GUIDES_HOME, ORIGIN } from '../src/content/site.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CONTENT = path.join(root, 'src', 'content')
const SRC = path.join(CONTENT, 'blog')
const DIST = path.join(root, 'dist')

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const readDir = (dir, base) => fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => readPost(fs.readFileSync(path.join(dir, f), 'utf8'), { base }))

export const loadPosts = (dir = SRC) => readDir(dir, '/blog').sort((a, b) => a.order - b.order)

// content2: the guides (businesses first) and the pages of their own.
export const loadGuides = (dir = path.join(CONTENT, 'guides')) => readDir(dir, '/guides')
    .sort((a, b) => (a.audience === b.audience ? a.order - b.order : a.audience === 'business' ? -1 : 1))
export const loadPages = (dir = path.join(CONTENT, 'pages')) => Object.fromEntries(readDir(dir, '').map((p) => [p.slug, p]))
export const loadAll = () => ({ posts: loadPosts(), guides: loadGuides(), pages: loadPages() })

const PUBLISHER = { '@type': 'Organization', name: 'LocAppoint', url: ORIGIN, logo: { '@type': 'ImageObject', url: `${ORIGIN}/android-chrome-512x512.png` } }
const PERSON = { '@type': 'Person', name: AUTHOR.name, jobTitle: AUTHOR.role, worksFor: { '@type': 'Organization', name: 'LocAppoint', url: ORIGIN }, description: AUTHOR.bio }

const crumbs = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ORIGIN}${p}` })),
})

const faqLd = (faq) => ({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
})

// "10 minutes" -> "PT10M"
const isoMinutes = (time) => {
    const m = /(\d+)\s*min/.exec(String(time || ''))
    return m ? `PT${m[1]}M` : undefined
}

const cardOf = (p) => (p.image && fs.existsSync(path.join(root, 'public', ...p.image.split('/').filter(Boolean))) ? `${ORIGIN}${p.image}` : null)

const isPost = (p) => p.path.startsWith('/blog/')
const isGuide = (p) => p.path.startsWith('/guides/')

// The Markdown copy: the title, who wrote it and when, where it lives, then the text.
export const postMarkdown = (p) => [
    `# ${p.title}`,
    '',
    isPost(p)
        ? `By ${AUTHOR.name}, ${AUTHOR.role}. First published ${longDate(p.published)}; figures checked ${longDate(p.checked)}.`
        : `LocAppoint${isGuide(p) ? `, a guide ${p.audience === 'client' ? 'for clients' : 'for businesses'}` : ''}. Checked ${longDate(p.checked)}.`,
    `Web page: ${ORIGIN}${p.path}`,
    '',
    p.lede,
    '',
    // Screenshots point at the site, so an agent reading the copy can open them.
    p.body.trim().replace(/!\[([^\]]*)\]\((\/[^)\s]+)\)/g, `![$1](${ORIGIN}$2)`),
    '',
].join('\n')

const crumbHtml = (p) => (isPost(p) ? '<p><a href="/blog">Blog</a></p>' : isGuide(p) ? '<p><a href="/guides">Guides</a></p>' : '')

// content4: the pages to read next, the same list the app shows under the page.
export const moreOf = (p, list) => {
    const named = (p.related || []).map((s) => list.find((x) => x.slug === s)).filter(Boolean)
    const same = list.filter((x) => x.slug !== p.slug && !named.includes(x) && (!p.audience || x.audience === p.audience))
    return isPost(p) ? [...named, ...same].slice(0, 3) : [...named, ...same]
}
const moreHtml = (p, more) => (more.length
    ? `<section><h2>${isPost(p) ? 'More from the blog' : p.audience === 'client' ? 'More guides for clients' : 'More guides for businesses'}</h2><ul>${more.map((m) => `<li><a href="${m.path}">${esc(m.title)}</a></li>`).join('')}</ul></section>`
    : '')

const docHtml = (p, more = []) => [
    '<article class="lc-static-post">',
    crumbHtml(p),
    `<h1>${esc(p.title)}</h1>`,
    `<p>${esc(p.lede)}</p>`,
    isPost(p)
        ? `<p>By ${esc(AUTHOR.name)}, ${esc(AUTHOR.role)}. Checked <time datetime="${esc(p.checked)}">${esc(longDate(p.checked))}</time>.</p>`
        : `<p>Checked <time datetime="${esc(p.checked)}">${esc(longDate(p.checked))}</time>.</p>`,
    ...(p.figures.length ? [`<dl>${p.figures.map((f) => `<dt>${esc(f.value)}</dt><dd>${esc(f.label)}</dd>`).join('')}</dl>`] : []),
    p.html,
    ...(isPost(p) ? [`<section><h2>About the author</h2><p>${esc(AUTHOR.bio)}</p></section>`] : []),
    moreHtml(p, more),
    '</article>',
].filter(Boolean).join('\n')

const listHtml = (title, lede, groups) => [
    '<main class="lc-static-post">',
    `<h1>${esc(title)}</h1>`,
    `<p>${esc(lede)}</p>`,
    ...groups.flatMap(([heading, items]) => [
        ...(heading ? [`<h2>${esc(heading)}</h2>`] : []),
        '<ol>',
        ...items.map((p) => `<li><a href="${p.path}">${esc(p.title)}</a><p>${esc(p.description)}</p></li>`),
        '</ol>',
    ]),
    '</main>',
].join('\n')

const page = (p, ld, extra = {}, more = []) => {
    const card = cardOf(p)
    if (card && ld[0]) ld[0].image = card
    return {
        title: `${p.seoTitle} | LocAppoint`,
        image: card,
        description: p.description,
        html: docHtml(p, more),
        ld,
        alternate: `${ORIGIN}${p.path}.md`,
        modified: p.checked,
        ...extra,
    }
}

export const buildContent = (posts, { guides = loadGuides(), pages: own = loadPages() } = {}) => {
    const out = {}

    // ---------- Blog ----------
    out[BLOG.path] = {
        title: BLOG.seoTitle,
        description: BLOG.description,
        html: listHtml(BLOG.title, BLOG.lede, [[null, posts]]),
        ld: [
            {
                '@context': 'https://schema.org',
                '@type': 'Blog',
                name: BLOG.title,
                description: BLOG.description,
                url: `${ORIGIN}${BLOG.path}`,
                publisher: PUBLISHER,
                blogPost: posts.map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: `${ORIGIN}${p.path}`, datePublished: p.published, dateModified: p.checked, author: { '@type': 'Person', name: AUTHOR.name } })),
            },
            crumbs([['LocAppoint', '/'], ['Blog', BLOG.path]]),
        ],
        modified: posts.map((p) => p.checked).sort().pop(),
    }
    for (const p of posts) {
        const url = `${ORIGIN}${p.path}`
        const ld = [
            {
                '@context': 'https://schema.org',
                '@type': 'BlogPosting',
                headline: p.title,
                description: p.description,
                url,
                mainEntityOfPage: { '@type': 'WebPage', '@id': url },
                datePublished: p.published,
                dateModified: p.checked,
                author: PERSON,
                publisher: PUBLISHER,
                image: `${ORIGIN}/og-image.png`,
                inLanguage: 'en',
                keywords: p.keywords.join(', '),
                wordCount: p.body.split(/\s+/).filter(Boolean).length,
            },
            crumbs([['LocAppoint', '/'], ['Blog', BLOG.path], [p.title, p.path]]),
        ]
        if (p.faq.length) ld.push(faqLd(p.faq))
        out[p.path] = page(p, ld, { type: 'article', article: { published: p.published, modified: p.checked, author: AUTHOR.name } }, moreOf(p, posts))
    }

    // ---------- Guides ----------
    if (guides.length) {
        out[GUIDES_HOME.path] = {
            title: `${GUIDES_HOME.seoTitle} | LocAppoint`,
            description: GUIDES_HOME.description,
            html: listHtml(GUIDES_HOME.title, GUIDES_HOME.lede, GUIDES_HOME.groups.map((g) => [g.title, guides.filter((x) => x.audience === g.audience)])),
            ld: [
                {
                    '@context': 'https://schema.org',
                    '@type': 'CollectionPage',
                    name: GUIDES_HOME.title,
                    description: GUIDES_HOME.description,
                    url: `${ORIGIN}${GUIDES_HOME.path}`,
                    publisher: PUBLISHER,
                    mainEntity: { '@type': 'ItemList', itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}${g.path}`, name: g.title })) },
                },
                crumbs([['LocAppoint', '/'], ['Guides', GUIDES_HOME.path]]),
            ],
            modified: guides.map((g) => g.checked).sort().pop(),
        }
    }
    for (const g of guides) {
        const url = `${ORIGIN}${g.path}`
        const ld = [
            {
                '@context': 'https://schema.org',
                '@type': 'HowTo',
                name: g.title,
                description: g.description,
                url,
                ...(isoMinutes(g.time) ? { totalTime: isoMinutes(g.time) } : {}),
                inLanguage: 'en',
                dateModified: g.checked,
                publisher: PUBLISHER,
                step: g.steps.map((st, i) => ({
                    '@type': 'HowToStep',
                    position: i + 1,
                    name: st.name,
                    text: st.text,
                    url: `${url}#${st.id}`,
                    ...(st.image ? { image: `${ORIGIN}${st.image}` } : {}),
                })),
            },
            crumbs([['LocAppoint', '/'], ['Guides', GUIDES_HOME.path], [g.title, g.path]]),
        ]
        if (g.faq.length) ld.push(faqLd(g.faq))
        out[g.path] = page(g, ld, {}, moreOf(g, guides))
    }

    // ---------- Help and About ----------
    if (own.help) {
        out['/help'] = page(own.help, [faqLd(own.help.faq), crumbs([['LocAppoint', '/'], ['Help', '/help']])])
    }
    if (own.about) {
        out['/about'] = page(own.about, [
            {
                '@context': 'https://schema.org',
                '@type': 'AboutPage',
                name: own.about.title,
                description: own.about.description,
                url: `${ORIGIN}/about`,
                mainEntity: {
                    '@type': 'Organization',
                    name: 'LocAppoint',
                    legalName: 'Locappoint Technologies Ltd',
                    url: ORIGIN,
                    email: 'hello@locappoint.com',
                    founder: [{ '@type': 'Person', name: 'Vincent Onu' }, { '@type': 'Person', name: 'Joseey John' }],
                    areaServed: [{ '@type': 'Country', name: 'Portugal' }, { '@type': 'Country', name: 'Nigeria' }],
                },
            },
            crumbs([['LocAppoint', '/'], ['About', '/about']]),
        ])
    }
    return out
}

// llms.txt: who we are in a few lines, then every page worth reading, the Markdown copies first.
export const llmsTxt = (posts, { guides = loadGuides(), pages: own = loadPages() } = {}) => [
    '# LocAppoint',
    '',
    '> LocAppoint is a booking platform for local businesses in Portugal and Nigeria. Clients find a business, see its real free times and book in a minute, with or without an account, on the web, the Android app or WhatsApp. Businesses get a free booking page, reminders, a client list and payments ahead.',
    '',
    '- Live in Portugal (Porto, Lisbon) and Nigeria (Lagos).',
    '- For businesses: free during the beta, with no subscription, no card and no cut of new clients. Later, a small fee applies only to bookings clients pay online.',
    '- Clients get reminders the day before and two hours before. In Nigeria clients can pay ahead by bank transfer or card through Paystack.',
    '- Operated by Locappoint Technologies Ltd (RC 9267124), Nigeria. Contact: hello@locappoint.com.',
    '',
    ...(own.help ? ['## Help', '', `- [Help: short answers](${ORIGIN}/help.md): ${own.help.description}`, ''] : []),
    ...GUIDES_HOME.groups.flatMap((grp) => {
        const list = guides.filter((g) => g.audience === grp.audience)
        return list.length ? [`## Guides ${grp.title.toLowerCase()}`, '', ...list.map((g) => `- [${g.title}](${ORIGIN}${g.path}.md): ${g.description}`), ''] : []
    }),
    '## Blog',
    '',
    ...posts.map((p) => `- [${p.title}](${ORIGIN}${p.path}.md): ${p.description}`),
    '',
    '## Main pages',
    '',
    `- [For business](${ORIGIN}/for-business): what a business gets, and how to set up a booking page.`,
    `- [Pricing](${ORIGIN}/pricing): what LocAppoint costs a business and a client.`,
    `- [Explore](${ORIGIN}/explore): search local businesses and their free times.`,
    `- [Get the app](${ORIGIN}/app): the Android app, on Google Play in Nigeria.`,
    ...(own.about ? [`- [About](${ORIGIN}/about.md): who we are, where we work and how to reach us.`] : []),
    `- [Contact](${ORIGIN}/contact): how to reach a person at LocAppoint.`,
    '',
    '## Optional',
    '',
    `- [Every guide, answer and blog post in one file](${ORIGIN}/llms-full.txt)`,
    `- [Booking policies: cancelling, refunds, reports](${ORIGIN}/legal/policies)`,
    `- [Privacy policy](${ORIGIN}/privacy)`,
    `- [Terms of service](${ORIGIN}/terms)`,
    '',
].join('\n')

export const llmsFull = (posts, { guides = loadGuides(), pages: own = loadPages() } = {}) => [
    '# LocAppoint: help, guides and blog',
    '',
    'Everything LocAppoint publishes to help people book and take bookings, in one file.',
    '',
    ...[own.help, own.about, ...guides, ...posts].filter(Boolean).map((p) => `---\n\n${postMarkdown(p)}`),
].join('\n')

export const writeContent = (dist = DIST, dir = SRC) => {
    const posts = loadPosts(dir)
    const guides = loadGuides()
    const own = loadPages()
    if (!posts.length) throw new Error('no posts found')
    for (const p of [...posts, ...guides, ...Object.values(own)]) {
        if (!p.slug || !p.title || !p.description || !p.published) throw new Error(`a page is missing its slug, title, description or date (${p.slug || p.title || 'unknown'})`)
    }
    for (const p of [...posts, ...guides, ...Object.values(own)]) {
        const file = path.join(dist, ...`${p.path}.md`.split('/').filter(Boolean))
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, postMarkdown(p))
    }
    const extra = { guides, pages: own }
    fs.writeFileSync(path.join(dist, 'content.json'), JSON.stringify(buildContent(posts, extra)))
    fs.writeFileSync(path.join(dist, 'llms.txt'), llmsTxt(posts, extra))
    fs.writeFileSync(path.join(dist, 'llms-full.txt'), llmsFull(posts, extra))
    return posts
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        writeContent()
        const { posts, guides, pages } = loadAll()
        console.log(`Written for crawlers and AI tools: ${posts.length} posts, ${guides.length} guides, ${Object.keys(pages).length} pages, llms.txt, llms-full.txt`)
    } catch (err) {
        console.error(`Blog and guide pages for crawlers were not written: ${err.message}`)
        console.error('The site still works; crawlers would see these pages without their text until the next build.')
    }
}
