// content1: the blog for readers who do not run the app. Runs after `vite build` and writes:
//   dist/content.json   each blog page's title, description, structured data and full text as HTML,
//                       which the site server puts inside the page (search engines, link previews,
//                       AI tools that read a page without running it)
//   dist/blog/<slug>.md each post as plain Markdown, for AI tools and agents
//   dist/llms.txt       what LocAppoint is and where everything is, for AI tools (llmstxt.org)
//   dist/llms-full.txt  every post in one file
// Reads the same Markdown files as the app. A failure is reported and does not stop the deploy.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPost, longDate } from '../src/content/markdown.js'
import { AUTHOR, BLOG, ORIGIN, postPath } from '../src/content/site.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(root, 'src', 'content', 'blog')
const DIST = path.join(root, 'dist')

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const loadPosts = (dir = SRC) => fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => readPost(fs.readFileSync(path.join(dir, f), 'utf8')))
    .sort((a, b) => a.order - b.order)

const PUBLISHER = { '@type': 'Organization', name: 'LocAppoint', url: ORIGIN, logo: { '@type': 'ImageObject', url: `${ORIGIN}/android-chrome-512x512.png` } }
const PERSON = { '@type': 'Person', name: AUTHOR.name, jobTitle: AUTHOR.role, worksFor: { '@type': 'Organization', name: 'LocAppoint', url: ORIGIN }, description: AUTHOR.bio }

const crumbs = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ORIGIN}${p}` })),
})

// The Markdown copy: the title, who wrote it and when, where it lives, then the text.
export const postMarkdown = (p) => [
    `# ${p.title}`,
    '',
    `By ${AUTHOR.name}, ${AUTHOR.role}. First published ${longDate(p.published)}; figures checked ${longDate(p.checked)}.`,
    `Web page: ${ORIGIN}${postPath(p.slug)}`,
    '',
    p.lede,
    '',
    p.body.trim(),
    '',
].join('\n')

const postHtml = (p) => [
    '<article class="lc-static-post">',
    '<p><a href="/blog">Blog</a></p>',
    `<h1>${esc(p.title)}</h1>`,
    `<p>${esc(p.lede)}</p>`,
    `<p>By ${esc(AUTHOR.name)}, ${esc(AUTHOR.role)}. Checked <time datetime="${esc(p.checked)}">${esc(longDate(p.checked))}</time>.</p>`,
    ...(p.figures.length ? [`<dl>${p.figures.map((f) => `<dt>${esc(f.value)}</dt><dd>${esc(f.label)}</dd>`).join('')}</dl>`] : []),
    p.html,
    `<section><h2>About the author</h2><p>${esc(AUTHOR.bio)}</p></section>`,
    '</article>',
].join('\n')

export const buildContent = (posts) => {
    const pages = {}
    pages[BLOG.path] = {
        title: BLOG.seoTitle,
        description: BLOG.description,
        html: [
            '<main class="lc-static-post">',
            `<h1>${esc(BLOG.title)}</h1>`,
            `<p>${esc(BLOG.lede)}</p>`,
            '<ol>',
            ...posts.map((p) => `<li><a href="${postPath(p.slug)}">${esc(p.title)}</a><p>${esc(p.description)}</p></li>`),
            '</ol>',
            '</main>',
        ].join('\n'),
        ld: [
            {
                '@context': 'https://schema.org',
                '@type': 'Blog',
                name: BLOG.title,
                description: BLOG.description,
                url: `${ORIGIN}${BLOG.path}`,
                publisher: PUBLISHER,
                blogPost: posts.map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: `${ORIGIN}${postPath(p.slug)}`, datePublished: p.published, dateModified: p.checked, author: { '@type': 'Person', name: AUTHOR.name } })),
            },
            crumbs([['LocAppoint', '/'], ['Blog', BLOG.path]]),
        ],
        modified: posts.map((p) => p.checked).sort().pop(),
    }
    for (const p of posts) {
        const url = `${ORIGIN}${postPath(p.slug)}`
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
            crumbs([['LocAppoint', '/'], ['Blog', BLOG.path], [p.title, postPath(p.slug)]]),
        ]
        if (p.faq.length) {
            ld.push({
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
            })
        }
        const card = p.image && fs.existsSync(path.join(root, 'public', ...p.image.split('/'))) ? `${ORIGIN}${p.image}` : null
        if (card) ld[0].image = card
        pages[postPath(p.slug)] = {
            title: `${p.seoTitle} | LocAppoint`,
            image: card,
            description: p.description,
            html: postHtml(p),
            ld,
            type: 'article',
            article: { published: p.published, modified: p.checked, author: AUTHOR.name },
            alternate: `${url}.md`,
            modified: p.checked,
        }
    }
    return pages
}

// llms.txt: who we are in a few lines, then every page worth reading, the Markdown copies first.
export const llmsTxt = (posts) => [
    '# LocAppoint',
    '',
    '> LocAppoint is a booking platform for local businesses in Portugal and Nigeria. Clients find a business, see its real free times and book in a minute, with or without an account, on the web, the Android app or WhatsApp. Businesses get a free booking page, reminders, a client list and payments ahead.',
    '',
    '- Live in Portugal (Porto, Lisbon) and Nigeria (Lagos).',
    '- For businesses: free during the beta, with no subscription, no card and no cut of new clients. Later, a small fee applies only to bookings clients pay online.',
    '- Clients get reminders the day before and two hours before. In Nigeria clients can pay ahead by bank transfer or card through Paystack.',
    '- Operated by Locappoint Technologies Ltd (RC 9267124), Nigeria. Contact: hello@locappoint.com.',
    '',
    '## Blog',
    '',
    ...posts.map((p) => `- [${p.title}](${ORIGIN}${postPath(p.slug)}.md): ${p.description}`),
    '',
    '## Main pages',
    '',
    `- [For business](${ORIGIN}/for-business): what a business gets, and how to set up a booking page.`,
    `- [Pricing](${ORIGIN}/pricing): what LocAppoint costs a business and a client.`,
    `- [Explore](${ORIGIN}/explore): search local businesses and their free times.`,
    `- [Get the app](${ORIGIN}/app): the Android app, on Google Play in Nigeria.`,
    `- [Contact](${ORIGIN}/contact): how to reach a person at LocAppoint.`,
    '',
    '## Optional',
    '',
    `- [Every blog post in one file](${ORIGIN}/llms-full.txt)`,
    `- [Privacy policy](${ORIGIN}/privacy)`,
    `- [Terms of service](${ORIGIN}/terms)`,
    '',
].join('\n')

export const llmsFull = (posts) => [
    '# LocAppoint blog: every post',
    '',
    `Written by ${AUTHOR.name}, ${AUTHOR.role}. ${BLOG.description}`,
    '',
    ...posts.map((p) => `---\n\n${postMarkdown(p)}`),
].join('\n')

export const writeContent = (dist = DIST, dir = SRC) => {
    const posts = loadPosts(dir)
    if (!posts.length) throw new Error('no posts found')
    for (const p of posts) if (!p.slug || !p.title || !p.description || !p.published) throw new Error(`a post is missing its slug, title, description or date (${p.slug || p.title || 'unknown'})`)
    fs.mkdirSync(path.join(dist, 'blog'), { recursive: true })
    for (const p of posts) fs.writeFileSync(path.join(dist, 'blog', `${p.slug}.md`), postMarkdown(p))
    fs.writeFileSync(path.join(dist, 'content.json'), JSON.stringify(buildContent(posts)))
    fs.writeFileSync(path.join(dist, 'llms.txt'), llmsTxt(posts))
    fs.writeFileSync(path.join(dist, 'llms-full.txt'), llmsFull(posts))
    return posts
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        const posts = writeContent()
        console.log(`Blog written for crawlers and AI tools: ${posts.length} posts, llms.txt, llms-full.txt`)
    } catch (err) {
        console.error(`Blog pages for crawlers were not written: ${err.message}`)
        console.error('The site still works; crawlers would see the blog without its text until the next build.')
    }
}
